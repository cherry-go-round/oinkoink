"""원본 HWP·HWPX로 파싱한 근거 조항의 위치를 보기용 PDF 기준으로 옮기기(S15P31A303-615).

-523 전에 적재한 Q&A는 원본 HWP·HWPX를 Upstage에 보내 파싱해서, 조항 좌표가 원본 렌더링 기준이다.
앱 뷰어는 -523이 만든 보기용 PDF를 열기 때문에 강조 상자와 쪽이 어긋난다. 새 공고는 파이프라인이
바꾼 PDF로 파싱하므로 이 모듈은 이미 적재한 차수만 고친다(일회성 `relocate-evidence`).

조항 행은 트리거가 UPDATE를 막는다. 그래서 공개 차수를 되읽어 근거 연결이 있는 조항만 위치를 바꾼
새 조항(`<원래 id>-n<차수>`, 525와 같은 새 id 규칙)으로 만들고, 근거 연결을 새 id로 바꾼 결과를
다음 차수로 돌려준다. 규칙·서류 등 객체와 조항 원문은 그대로이고 LLM은 부르지 않는다.

조항 맞추기는 글자로 한다(공백·기호를 뺀 글자). 같은 구조(블록·항목·표 행)의 새 조항 중
1. 글자가 같은 것, 2. 같은 쪽에서 이어진 블록 여러 개를 이은 글자가 같은 것(상자는 합집합),
3. 한쪽이 다른 쪽을 품고 길이 비가 0.8 이상인 것 순서로 찾는다. 못 맞추면 옛 조항을 그대로 둔다.
"""

from __future__ import annotations

import hashlib
import re
from collections.abc import Sequence
from dataclasses import dataclass, field
from typing import Any

from oinkoink_ai.schema.codes import FileFormat, LocatorKind
from oinkoink_ai.schema.models import Clause, Document
from oinkoink_ai.schema.result import ExtractionResult
from oinkoink_ai.store.clause_remap import replace_clause_ids
from oinkoink_ai.store.object_store import ObjectStore
from oinkoink_ai.worker.pipeline import ParseFn

MIN_CONTAIN_RATIO = 0.8
_NOT_WORD = re.compile(r"[\W_]+")
_ITEM_ID = re.compile(r"-i\d+$")
_ROW_ID = re.compile(r"-r\d+$")
_SOURCE_KEYS = ("notice_version", "document", "clause")  # 객체가 아닌 칸(근거 연결이 없다)
_LOCATOR_FIELDS = (
    "locator_kind",
    "page_index",
    "printed_page",
    "bbox",
    "table_index",
    "row_index",
    "row_coord_source",
)


@dataclass
class DocumentRelocation:
    """문서 1개의 맞추기 결과."""

    document_id: str
    linked: int  # 근거 연결이 있는 조항 수
    parse_result_s3_key: str = ""
    page_count: int = 0
    exact: int = 0
    joined: int = 0
    contained: int = 0
    page_changed: int = 0
    unmatched: list[str] = field(default_factory=list)

    @property
    def matched(self) -> int:
        return self.exact + self.joined + self.contained

    def to_report(self) -> dict[str, Any]:
        return {
            "document_id": self.document_id,
            "parse_result_s3_key": self.parse_result_s3_key,
            "page_count": self.page_count,
            "linked": self.linked,
            "exact": self.exact,
            "joined": self.joined,
            "contained": self.contained,
            "page_changed": self.page_changed,
            "unmatched": self.unmatched,
        }


@dataclass
class Relocation:
    """새 차수 결과와 문서별 맞추기 결과. 옮긴 조항이 없으면 `result`는 None이다."""

    notice_version_id: str
    rule_revision: int
    result: ExtractionResult | None
    documents: list[DocumentRelocation]
    mapping: dict[str, str]  # 옛 조항 id → 새 조항 id

    def to_report(self) -> dict[str, Any]:
        return {
            "kind": "relocate-evidence",
            "notice_version_id": self.notice_version_id,
            "rule_revision": self.rule_revision,
            "relocated": len(self.mapping),
            "documents": [d.to_report() for d in self.documents],
        }


def relocate_evidence(
    result: ExtractionResult, *, revision: int, store: ObjectStore, parse: ParseFn
) -> Relocation:
    """원본 HWP·HWPX로 파싱한 문서의 근거 조항을 보기용 PDF 위치로 옮긴 차수 `revision` 결과."""
    version_id = result.notice_version[0].notice_version_id
    dumped = result.model_dump(mode="json", by_alias=True)
    linked = _list_linked_ids(dumped, {c.clause_id for c in result.clause})
    documents: list[DocumentRelocation] = []
    new_clauses: list[Clause] = []
    mapping: dict[str, str] = {}
    updated_documents: dict[str, DocumentRelocation] = {}
    for document in result.document:
        if not is_parsed_from_original(document):
            continue
        olds = [c for c in result.clause if c.document_id == document.document_id]
        olds = [c for c in olds if c.clause_id in linked]
        if not olds:
            continue
        assert document.converted_s3_key is not None
        pdf = store.get_object(document.converted_s3_key)
        parsed = parse(_as_converted_pdf(document, pdf), pdf)
        relocation = DocumentRelocation(
            document.document_id,
            len(olds),
            parse_result_s3_key=parsed.parse_result_key,
            page_count=parsed.page_count,
        )
        for old, new in _relocate_clauses(olds, parsed.clauses, relocation):
            fresh = old.model_copy(
                update={
                    **new,
                    "clause_id": f"{old.clause_id}-n{revision}",
                    "rule_revision": revision,
                }
            )
            new_clauses.append(Clause.model_validate(fresh.model_dump()))
            mapping[old.clause_id] = fresh.clause_id
        documents.append(relocation)
        if relocation.matched:
            updated_documents[document.document_id] = relocation
    if not mapping:
        return Relocation(version_id, revision, None, documents, mapping)
    return Relocation(
        version_id,
        revision,
        _build_next_revision(dumped, revision, mapping, new_clauses, updated_documents),
        documents,
        mapping,
    )


def is_parsed_from_original(document: Document) -> bool:
    """보기용 PDF가 있는데 파싱은 원본(HWP·HWPX)으로 했는지. 파싱 결과 키가 원본 해시 기준이다."""
    return (
        document.converted_s3_key is not None
        and document.content_hash is not None
        and document.parse_result_s3_key is not None
        and document.parse_result_s3_key.startswith(f"parsed/{document.content_hash}/")
    )


def _list_linked_ids(dumped: dict[str, Any], clause_ids: set[str]) -> set[str]:
    """객체(규칙·서류 등) 안에 값으로 들어 있는 조항 id."""
    found: set[str] = set()

    def walk(node: Any) -> None:
        if isinstance(node, dict):
            for value in node.values():
                walk(value)
        elif isinstance(node, list):
            for value in node:
                walk(value)
        elif isinstance(node, str) and node in clause_ids:
            found.add(node)

    walk({k: v for k, v in dumped.items() if k not in _SOURCE_KEYS})
    return found


def _as_converted_pdf(document: Document, pdf: bytes) -> Document:
    """파이프라인과 같은 파싱용 사본. id는 원본 문서 그대로다."""
    return document.model_copy(
        update={"file_format": FileFormat.PDF, "content_hash": hashlib.sha256(pdf).hexdigest()}
    )


def _relocate_clauses(
    olds: Sequence[Clause], news: Sequence[Clause], relocation: DocumentRelocation
) -> list[tuple[Clause, dict[str, Any]]]:
    """맞춘 (옛 조항, 새 위치 칸). 원문 순서를 따라가며 앞에서 맞춘 자리 뒤를 먼저 본다."""
    pdf_news = [c for c in news if c.locator_kind != LocatorKind.SHEET_ROW]
    texts = [_normalize(c.text) for c in pdf_news]
    shapes = [_shape(c.clause_id) for c in pdf_news]
    moved: list[tuple[Clause, dict[str, Any]]] = []
    cursor = 0
    for old in olds:
        target, shape = _normalize(old.text), _shape(old.clause_id)
        same = [i for i, s in enumerate(shapes) if s == shape]
        found = _find_exact(target, same, texts, cursor)
        kind = "exact"
        if found is None and shape == "block":
            found = _find_joined(target, same, pdf_news, texts, cursor)
            kind = "joined"
        if found is None:
            found = _find_contained(target, same, texts, cursor)
            kind = "contained"
        if found is None:
            relocation.unmatched.append(old.clause_id)
            continue
        setattr(relocation, kind, getattr(relocation, kind) + 1)
        location = _build_location([pdf_news[i] for i in found])
        if location["page_index"] != old.page_index:
            relocation.page_changed += 1
        moved.append((old, location))
        cursor = found[-1] + 1
    return moved


def _normalize(text: str) -> str:
    return _NOT_WORD.sub("", text)


def _shape(clause_id: str) -> str:
    if _ROW_ID.search(clause_id):
        return "row"
    if _ITEM_ID.search(clause_id):
        return "item"
    return "block"


def _prefer_after(indices: Sequence[int], cursor: int) -> list[int]:
    """앞에서 맞춘 자리 뒤를 먼저, 그다음 앞쪽."""
    return [i for i in indices if i >= cursor] + [i for i in indices if i < cursor]


def _find_exact(
    target: str, indices: Sequence[int], texts: Sequence[str], cursor: int
) -> list[int] | None:
    if not target:
        return None
    for i in _prefer_after(indices, cursor):
        if texts[i] == target:
            return [i]
    return None


def _find_joined(
    target: str,
    indices: Sequence[int],
    news: Sequence[Clause],
    texts: Sequence[str],
    cursor: int,
) -> list[int] | None:
    """같은 쪽에서 이어진 블록 여러 개를 이은 글자가 같은 자리."""
    if not target:
        return None
    blocks = list(indices)
    starts = [p for p, i in enumerate(blocks) if i >= cursor]
    starts += [p for p, i in enumerate(blocks) if i < cursor]
    for start in starts:
        run, joined = [blocks[start]], texts[blocks[start]]
        if not joined or not target.startswith(joined):
            continue
        for nxt in blocks[start + 1 :]:
            if news[nxt].page_index != news[run[0]].page_index:
                break
            candidate = joined + texts[nxt]
            if not target.startswith(candidate):
                break
            run.append(nxt)
            joined = candidate
            if joined == target:
                return run
    return None


def _find_contained(
    target: str, indices: Sequence[int], texts: Sequence[str], cursor: int
) -> list[int] | None:
    """한쪽이 다른 쪽을 품고 길이 비가 기준 이상인 것 중 비가 가장 큰 자리."""
    if not target:
        return None
    best: tuple[float, int] | None = None
    for i in _prefer_after(indices, cursor):
        text = texts[i]
        if not text or (target not in text and text not in target):
            continue
        ratio = min(len(text), len(target)) / max(len(text), len(target))
        if ratio >= MIN_CONTAIN_RATIO and (best is None or ratio > best[0]):
            best = (ratio, i)
    return None if best is None else [best[1]]


def _build_location(found: Sequence[Clause]) -> dict[str, Any]:
    """새 조항 1개면 그 위치 칸 그대로, 여럿이면 첫 블록 쪽에 상자 합집합."""
    first = found[0]
    if len(found) == 1:
        return {name: getattr(first, name) for name in _LOCATOR_FIELDS}
    boxes = [c.bbox for c in found if c.bbox is not None]
    bbox = None
    if boxes:
        bbox = [
            min(b[0] for b in boxes),
            min(b[1] for b in boxes),
            max(b[2] for b in boxes),
            max(b[3] for b in boxes),
        ]
    return {
        "locator_kind": LocatorKind.PDF_BLOCK,
        "page_index": first.page_index,
        "printed_page": first.printed_page,
        "bbox": bbox,
        "table_index": None,
        "row_index": None,
        "row_coord_source": None,
    }


def _build_next_revision(
    dumped: dict[str, Any],
    revision: int,
    mapping: dict[str, str],
    new_clauses: Sequence[Clause],
    documents: dict[str, DocumentRelocation],
) -> ExtractionResult:
    """객체의 근거 id를 새 id로 바꾸고 차수를 올린다. 옛 조항은 남는다(이전 차수 근거)."""
    if dumped.get("change_summary"):
        # 정정 요약의 차수 칸(to_rule_revision)까지 옮기는 일은 대상(최초 버전)에 없어 하지 않는다
        raise ValueError("정정 요약이 있는 공고 버전은 옮기지 않는다")
    data: dict[str, Any] = {}
    for key, value in dumped.items():
        data[key] = value if key in _SOURCE_KEYS else replace_clause_ids(value, mapping)
        if key not in _SOURCE_KEYS:
            for row in data[key]:
                if "rule_revision" in row:
                    row["rule_revision"] = revision
    data["notice_version"] = [{**dumped["notice_version"][0], "rule_revision": revision}]
    data["document"] = [
        {
            **doc,
            "parse_result_s3_key": documents[doc["document_id"]].parse_result_s3_key,
            "page_count": documents[doc["document_id"]].page_count,
        }
        if doc["document_id"] in documents
        else doc
        for doc in dumped["document"]
    ]
    data["clause"] = [
        *dumped["clause"],
        *(c.model_dump(mode="json", by_alias=True) for c in new_clauses),
    ]
    return ExtractionResult.model_validate(data)

"""근거 조항 위치 옮기기(S15P31A303-615). 제주 표본의 Q&A 조항 3개를 가짜 PDF 파싱 결과에 맞춘다."""

import hashlib
import json
from pathlib import Path

from oinkoink_ai.parse.document import ParseResult
from oinkoink_ai.schema.models import Clause, Document
from oinkoink_ai.schema.result import ExtractionResult
from oinkoink_ai.store.object_store import MemoryObjectStore
from oinkoink_ai.worker.relocate_evidence import is_parsed_from_original, relocate_evidence

SAMPLE = Path(__file__).parents[1] / "fixtures" / "extraction_samples" / "jeju-youth-purchase.json"
PDF = b"%PDF-1.7 converted qna"
PDF_PREFIX = f"C-{hashlib.sha256(PDF).hexdigest()[:8]}"
CONVERTED_KEY = "converted/qna.pdf"
OLD_IDS = ("C-52279bd5-0005", "C-52279bd5-0007", "C-52279bd5-0012")


def _load(*, parsed_from_pdf: bool = False) -> ExtractionResult:
    """Q&A 문서에 보기용 PDF가 있고, 파싱은 원본(HWPX) 해시로 한 것처럼 만든다."""
    data = json.loads(SAMPLE.read_text(encoding="utf-8"))
    for doc in data["document"]:
        if doc["document_kind"] == "QNA":
            parsed_hash = "pdfhash" if parsed_from_pdf else doc["content_hash"]
            doc["converted_s3_key"] = CONVERTED_KEY
            doc["parse_result_s3_key"] = f"parsed/{parsed_hash}/opts.json"
    return ExtractionResult.model_validate(data)


def _old(result: ExtractionResult, clause_id: str) -> Clause:
    return next(c for c in result.clause if c.clause_id == clause_id)


def _new_clause(old: Clause, number: int, *, text: str | None = None, **location) -> Clause:
    """새 PDF 파싱이 만든 조항. 번호·위치가 달라졌다."""
    return old.model_copy(
        update={"clause_id": f"{PDF_PREFIX}-{number:04d}", "text": text or old.text, **location}
    )


class _Parse:
    def __init__(self, clauses: list[Clause]) -> None:
        self.clauses = clauses
        self.calls: list[Document] = []

    def __call__(self, document: Document, content: bytes) -> ParseResult:
        self.calls.append(document)
        assert content == PDF
        return ParseResult(
            document_id=document.document_id,
            page_count=10,
            parse_result_key="parsed/pdfhash/opts.json",
            reused=False,
            clauses=self.clauses,
            extras={},
        )


def _store() -> MemoryObjectStore:
    store = MemoryObjectStore()
    store.save_object(CONVERTED_KEY, PDF, "application/pdf")
    return store


def _shifted(result: ExtractionResult) -> list[Clause]:
    """0005는 그대로, 0007은 같은 쪽 블록 둘로 나뉜다. 0012는 다음 쪽으로 밀리고 끝이 빠졌다."""
    table, para, single = (_old(result, i) for i in OLD_IDS)
    half = len(para.text) // 2
    return [
        _new_clause(table, 6, bbox=[0.1, 0.31, 0.9, 0.72]),
        _new_clause(para, 8, text=para.text[:half], bbox=[0.1, 0.79, 0.9, 0.85]),
        _new_clause(para, 9, text=para.text[half:], bbox=[0.1, 0.85, 0.9, 0.93]),
        _new_clause(single, 14, text=single.text[:-3], page_index=2, bbox=[0.1, 0.1, 0.9, 0.2]),
    ]


def test_linked_qna_clauses_move_to_pdf_locations() -> None:
    result = _load()
    parse = _Parse(_shifted(result))

    relocation = relocate_evidence(result, revision=1, store=_store(), parse=parse)

    [doc] = relocation.documents
    assert (doc.linked, doc.exact, doc.joined, doc.contained) == (3, 1, 1, 1)
    assert doc.unmatched == [] and doc.page_changed == 1
    assert relocation.mapping == {old: f"{old}-n1" for old in OLD_IDS}
    assert parse.calls[0].file_format == "PDF"
    assert parse.calls[0].content_hash == hashlib.sha256(PDF).hexdigest()

    new = relocation.result
    assert new is not None
    moved = {c.clause_id: c for c in new.clause}
    assert moved["C-52279bd5-0005-n1"].bbox == [0.1, 0.31, 0.9, 0.72]
    assert moved["C-52279bd5-0007-n1"].bbox == [0.1, 0.79, 0.9, 0.93]  # 두 블록 합집합
    assert moved["C-52279bd5-0012-n1"].page_index == 2
    for old in OLD_IDS:  # 원문은 옛 조항 그대로, 옛 조항도 남는다
        assert moved[f"{old}-n1"].text == moved[old].text
        assert moved[f"{old}-n1"].text_hash == moved[old].text_hash
        assert moved[f"{old}-n1"].rule_revision == 1
    assert len(new.clause) == len(result.clause) + 3


def test_objects_only_change_evidence_ids_and_revision() -> None:
    result = _load()
    relocation = relocate_evidence(
        result, revision=1, store=_store(), parse=_Parse(_shifted(result))
    )
    new = relocation.result
    assert new is not None

    assert new.notice_version[0].rule_revision == 1
    back = {v: k for k, v in relocation.mapping.items()}
    for name in ("rule", "doc_requirement", "schedule_item", "notice_action"):
        before = [r.model_dump(mode="json") for r in getattr(result, name)]
        after = []
        for row in getattr(new, name):
            dumped = row.model_dump(mode="json")
            assert dumped["rule_revision"] == 1
            dumped["rule_revision"] = 0
            dumped["evidence_clause_ids"] = [back.get(i, i) for i in dumped["evidence_clause_ids"]]
            after.append(dumped)
        assert after == before, name
    evidence = {i for r in new.rule for i in r.evidence_clause_ids}
    assert not evidence & set(OLD_IDS)
    [qna] = [d for d in new.document if d.document_kind == "QNA"]
    assert (qna.parse_result_s3_key, qna.page_count) == ("parsed/pdfhash/opts.json", 10)
    assert qna.converted_s3_key == CONVERTED_KEY


def test_unmatched_clause_keeps_old_id() -> None:
    result = _load()
    clauses = _shifted(result)
    clauses[-1] = clauses[-1].model_copy(update={"text": "전혀 다른 질문과 답"})

    relocation = relocate_evidence(result, revision=1, store=_store(), parse=_Parse(clauses))

    assert relocation.documents[0].unmatched == ["C-52279bd5-0012"]
    assert "C-52279bd5-0012" not in relocation.mapping
    assert relocation.result is not None
    evidence = {i for r in relocation.result.rule for i in r.evidence_clause_ids}
    assert "C-52279bd5-0012" in evidence


def test_document_parsed_from_pdf_is_skipped() -> None:
    result = _load(parsed_from_pdf=True)
    parse = _Parse([])

    relocation = relocate_evidence(result, revision=1, store=_store(), parse=parse)

    assert parse.calls == [] and relocation.documents == []
    assert relocation.result is None and relocation.mapping == {}
    [qna] = [d for d in result.document if d.document_kind == "QNA"]
    assert not is_parsed_from_original(qna)


def test_nothing_matched_gives_no_revision() -> None:
    result = _load()
    nothing = [c.model_copy(update={"text": "무관한 글"}) for c in _shifted(result)]

    relocation = relocate_evidence(result, revision=1, store=_store(), parse=_Parse(nothing))

    assert relocation.result is None
    assert relocation.documents[0].unmatched == list(OLD_IDS)
    assert relocation.to_report()["relocated"] == 0

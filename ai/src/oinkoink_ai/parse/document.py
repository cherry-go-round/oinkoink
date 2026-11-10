"""문서 1개 파싱: P0 ②③(해시 재사용·열람 암호) → P1(Upstage, 응답 원본 S3) → P2(후처리).

수집·DB를 모르는 단계다. 입력은 스키마 Document 행과 파일 바이트, 출력은 스키마 Clause 목록과
처리용 칸이다. 저장(document.parse_result_s3_key, clause 행)은 228, 실행 순서는
worker(229)가 맡는다.
"""

import hashlib
import json
import logging
import time
from dataclasses import dataclass
from datetime import UTC, datetime
from typing import Any, Protocol

from oinkoink_ai.parse.blocks import Block, build_blocks, fill_printed_pages
from oinkoink_ai.parse.clause_kind import classify_clause_kind
from oinkoink_ai.parse.coords import PdfRulings, build_row_boxes
from oinkoink_ai.parse.house_pdf import read_house_pdf_rows
from oinkoink_ai.parse.items import build_item_bbox, split_items
from oinkoink_ai.parse.pdf import (
    EncryptedPdfError,
    PdfChunk,
    PdfOpenError,
    count_pdf_pages,
    split_pdf,
)
from oinkoink_ai.parse.sections import fill_section_paths
from oinkoink_ai.parse.sheet import read_sheet_rows
from oinkoink_ai.parse.tables import TableGroup, build_table_rows, group_tables
from oinkoink_ai.parse.text_hash import build_text_hash
from oinkoink_ai.schema.codes import (
    ClauseKind,
    DocumentKind,
    FileFormat,
    LocatorKind,
    ProcessingFailureDetail,
    RowCoordSource,
)
from oinkoink_ai.schema.models import Clause, Document
from oinkoink_ai.store.object_store import (
    ObjectStore,
    build_parse_meta_key,
    build_parse_result_key,
)

logger = logging.getLogger(__name__)

# Upstage Document Parse 옵션(파이프라인 P1). 바꾸면 옵션 해시가 바뀌어 같은 파일도 다시 부른다
UPSTAGE_FORM: dict[str, str] = {
    "model": "document-parse",
    "mode": "standard",
    "ocr": "auto",
    "coordinates": "true",
    "output_formats": '["html", "text", "markdown"]',
    "merge_multipage_tables": "false",  # 효과가 없었다(149 B2). 표 잇기는 tables.py
    "words": "true",  # 표 행·항목 좌표용 단어 좌표. 쪽당 과금이 같다(149·150, 10/28 결정)
    "base64_encoding": "[]",
}
OPTIONS_HASH = hashlib.sha256(json.dumps(UPSTAGE_FORM, sort_keys=True).encode()).hexdigest()[:8]
_SHEET_OPTIONS_HASH = "sheet-v1"  # xlsx 읽은 결과의 parsed/ 키. Upstage 옵션과 무관하다(285)
_HOUSE_PDF_OPTIONS_HASH = "house-pdf-v1"  # 주택목록 PDF 글자층 표 읽은 결과의 parsed/ 키(514)


class UpstageParser(Protocol):
    def fetch_parse_result(
        self, file_name: str, content: bytes, form: dict[str, str]
    ) -> dict[str, Any]: ...


class DocumentParseError(Exception):
    """이 문서를 조항으로 만들지 못했다.

    failure_detail은 공고 버전 processing_failure_detail 값이다. 외부 API 실패
    (ExternalServiceError)는 감싸지 않고 그대로 올린다. 401·402·403이면 배치의 Upstage
    호출을 멈출지 worker가 상태 코드로 정한다(파이프라인 P1).
    """

    def __init__(self, failure_detail: ProcessingFailureDetail, message: str):
        self.failure_detail = failure_detail
        super().__init__(message)


@dataclass
class ClauseExtra:
    """처리용 칸(파이프라인 P2 출력). 저장하지 않고 다음 단계(묶기·추출)만 쓴다."""

    category: str | None = (
        None  # Upstage 요소 종류(paragraph·list·table·heading1·header·footer·figure)
    )
    is_heading: bool = False
    is_page_furniture: bool = False
    html: str | None = None  # 표 블록의 원문 html
    item_marker: str | None = None  # 재분할 항목의 기호(①, ①-㉮ …)
    row_cells: list[str] | None = None  # 표 행의 칸 글자
    short_text: str | None = None  # 위 행과 같은 긴 칸을 줄인 행 글. 묶음 렌더링에만(514)
    sheet_cells: tuple[tuple[str, str], ...] | None = None  # 시트 행의 (머리글, 값)(285)
    # 표 행 좌표 출처는 스키마 칸 Clause.row_coord_source로 옮겼다(3.2 P26)


@dataclass
class ParseResult:
    document_id: str
    page_count: int
    parse_result_key: str
    reused: bool  # S3에 있던 응답을 다시 썼으면 True(Upstage 호출 없음)
    clauses: list[Clause]
    extras: dict[str, ClauseExtra]  # clause_id → 처리용 칸


def parse_document(
    document: Document, content: bytes, *, upstage: UpstageParser, store: ObjectStore
) -> ParseResult:
    """문서 1개(PDF, HWP·HWPX, XLSX)를 조항으로 만든다.

    같은 파일·같은 옵션의 응답이 S3에 있으면 Upstage를 부르지 않는다. HWP·HWPX는 나누지 않고
    원본을 그대로 보낸다(229. 표시 PDF 변환이 생기기 전의 대안 — 파이프라인 9절 "HWP 직접
    파싱", 근거 쪽은 Upstage가 그린 쪽이다). XLSX는 Upstage 없이 코드로 읽는다(285). 그 밖의
    형식(XLS 등)은 PARSE_FAILED다.
    """
    content_hash = hashlib.sha256(content).hexdigest()
    if content_hash != document.content_hash:
        raise ValueError(f"{document.document_id}: 파일 해시가 document.content_hash와 다르다")
    if document.file_format == FileFormat.XLSX:
        return _parse_sheet_document(document, content, content_hash, store)
    if document.document_kind == DocumentKind.HOUSE_LIST and document.file_format == FileFormat.PDF:
        return _parse_house_pdf_document(document, content, content_hash, store)

    chunks, suffix = _split_document(document, content)
    page_count = sum(c.page_count for c in chunks)

    key = build_parse_result_key(content_hash, OPTIONS_HASH)
    reused = store.has_object(key)
    if reused:
        response = json.loads(store.get_object(key))
        logger.info("parse reuse %s pages=%d", document.document_id, page_count)
    else:
        started = time.monotonic()
        response = _fetch_chunks(content_hash, chunks, upstage, suffix)
        elapsed = round(time.monotonic() - started, 2)
        store.save_object(key, _dump(response), "application/json")
        meta = {
            "content_hash": content_hash,
            "options_hash": OPTIONS_HASH,
            "options": UPSTAGE_FORM,
            "page_count": page_count,
            "usage_pages": (response.get("usage") or {}).get("pages"),
            "model": response.get("model"),
            "chunks": response.get("chunks"),
            "elapsed_seconds": elapsed,
            "called_at": datetime.now(UTC).isoformat(timespec="seconds"),
        }
        store.save_object(
            build_parse_meta_key(content_hash, OPTIONS_HASH), _dump(meta), "application/json"
        )
        logger.info(
            "parse upstage %s pages=%d seconds=%.1f", document.document_id, page_count, elapsed
        )

    if not page_count:  # HWP·HWPX는 Upstage가 센 쪽 수
        page_count = (response.get("usage") or {}).get("pages") or 0
    pdf = content if document.file_format == FileFormat.PDF else None
    try:
        clauses, extras = build_clauses(response, document.document_id, content_hash, pdf=pdf)
    except Exception as e:  # 후처리 코드 예외는 그 문서 PARSE_FAILED(파이프라인 P2 실패)
        raise DocumentParseError(
            ProcessingFailureDetail.PARSE_FAILED, f"후처리 실패 ({type(e).__name__})"
        ) from e
    return ParseResult(
        document_id=document.document_id,
        page_count=page_count,
        parse_result_key=key,
        reused=reused,
        clauses=clauses,
        extras=extras,
    )


def _parse_sheet_document(
    document: Document, content: bytes, content_hash: str, store: ObjectStore
) -> ParseResult:
    """xlsx → 시트 행 조항. 쪽이 없어 공고당 크레딧 상한을 늘리지 않는다."""
    try:
        rows = read_sheet_rows(content)
    except Exception as e:  # 깨진 파일·행 상한. 내용은 믿지 않으므로 예외 이름만 남긴다
        raise DocumentParseError(
            ProcessingFailureDetail.PARSE_FAILED, f"시트를 읽지 못함 ({type(e).__name__})"
        ) from e
    clauses: list[Clause] = []
    extras: dict[str, ClauseExtra] = {}
    for row in rows:
        clause_id = f"C-{content_hash[:8]}-s{row.sheet_index}-r{row.row_index:05d}"
        clauses.append(
            Clause(
                clause_id=clause_id,
                document_id=document.document_id,
                locator_kind=LocatorKind.SHEET_ROW,
                sheet_name=row.sheet_name,
                row_index=row.row_index,
                text=row.text,
                section_path=[row.sheet_name],
                clause_kind=ClauseKind.DATA,
                topic=row.sheet_name,
                text_hash=build_text_hash(row.text),
            )
        )
        extras[clause_id] = ClauseExtra(sheet_cells=row.cells)
    key = build_parse_result_key(content_hash, _SHEET_OPTIONS_HASH)
    reused = store.has_object(key)
    if not reused:
        body = [{"sheet": r.sheet_name, "row": r.row_index, "cells": r.cells} for r in rows]
        store.save_object(key, json.dumps(body, ensure_ascii=False).encode(), "application/json")
    logger.info("parse sheet %s rows=%d", document.document_id, len(rows))
    return ParseResult(
        document_id=document.document_id,
        page_count=0,
        parse_result_key=key,
        reused=reused,
        clauses=clauses,
        extras=extras,
    )


def _parse_house_pdf_document(
    document: Document, content: bytes, content_hash: str, store: ObjectStore
) -> ParseResult:
    """주택목록 PDF → 글자층 표 행 조항(514). Upstage를 부르지 않는다.

    주택목록 PDF는 묶음(LLM 입력)에 쓰지 않고 주택 만들기(`extract.houses`)만 읽는다. Upstage는
    이 표의 칸을 섞어 읽어 쓸 수 없었다. 머리글 표가 없으면(요약표·스캔본) 조항 없이 넘긴다.
    """
    rows = read_house_pdf_rows(content)
    clauses: list[Clause] = []
    extras: dict[str, ClauseExtra] = {}
    for row in rows:
        clause_id = f"C-{content_hash[:8]}-h{row.row_index:05d}"
        clauses.append(
            Clause(
                clause_id=clause_id,
                document_id=document.document_id,
                locator_kind=LocatorKind.PDF_TABLE_ROW,
                page_index=row.page_index,
                printed_page=str(row.page_index + 1),
                bbox=row.bbox,
                table_index=row.table_index,
                row_index=row.row_index,
                row_coord_source=RowCoordSource.WORDS if row.bbox else None,
                text=row.text,
                section_path=[],
                clause_kind=ClauseKind.DATA,
                topic="주택목록",
                text_hash=build_text_hash(row.text),
            )
        )
        extras[clause_id] = ClauseExtra(category="table_row", sheet_cells=row.cells)
    key = build_parse_result_key(content_hash, _HOUSE_PDF_OPTIONS_HASH)
    reused = store.has_object(key)
    if not reused:
        body = [{"page": r.page_index, "row": r.row_index, "cells": r.cells} for r in rows]
        store.save_object(key, json.dumps(body, ensure_ascii=False).encode(), "application/json")
    logger.info("parse house pdf %s rows=%d", document.document_id, len(rows))
    return ParseResult(
        document_id=document.document_id,
        page_count=_count_house_pdf_pages(content),
        parse_result_key=key,
        reused=reused,
        clauses=clauses,
        extras=extras,
    )


def _count_house_pdf_pages(content: bytes) -> int:
    try:
        return count_pdf_pages(content)
    except (PdfOpenError, EncryptedPdfError):
        return 0


def build_clauses(
    response: dict[str, Any], document_id: str, content_hash: str, *, pdf: bytes | None = None
) -> tuple[list[Clause], dict[str, ClauseExtra]]:
    """Upstage 응답 → 블록·항목·표 행 조항(P2 ①~⑧). API를 부르지 않는다.

    pdf는 원본 PDF 바이트다. 표 행 경계를 그 쪽 가로 괘선에 맞출 때만 쓴다(269). 없으면(HWP·HWPX,
    테스트) 괘선 없이 틈 가운데로 나눈다.
    """
    prefix = f"C-{content_hash[:8]}"
    blocks = build_blocks(response)
    missing_page = [b for b in blocks if b.page_index is None]
    if missing_page:
        logger.warning("parse skip %s elements without page=%d", document_id, len(missing_page))
        blocks = [b for b in blocks if b.page_index is not None]
    fill_printed_pages(blocks)
    fill_section_paths(blocks)

    clauses: list[Clause] = []
    extras: dict[str, ClauseExtra] = {}
    block_ids: dict[int, str] = {}

    def add(clause: Clause, extra: ClauseExtra) -> None:
        clauses.append(clause)
        extras[clause.clause_id] = extra

    for block in blocks:
        clause_id = f"{prefix}-{block.seq:04d}"
        block_ids[block.seq] = clause_id
        add(
            _make_clause(clause_id, document_id, LocatorKind.PDF_BLOCK, block, block.text),
            ClauseExtra(
                category=block.category,
                is_heading=block.is_heading,
                is_page_furniture=block.is_page_furniture,
                html=block.html if block.category == "table" else None,
            ),
        )

    for n, item in enumerate(split_items(blocks), 1):
        parent_id = block_ids[item.blocks[0].seq]
        add(
            Clause(
                clause_id=f"{parent_id}-i{n:02d}",
                document_id=document_id,
                locator_kind=LocatorKind.PDF_BLOCK,
                page_index=item.page_index,
                printed_page=item.printed_page,
                bbox=build_item_bbox(item),
                parent_clause_id=parent_id,
                text=item.text,
                section_path=item.section_path,
                clause_kind=classify_clause_kind(item.section_path),
                topic=_topic(item.section_path),
                text_hash=build_text_hash(item.text),
            ),
            ClauseExtra(category=item.blocks[0].category, item_marker=item.marker),
        )

    groups = group_tables(blocks)
    row_boxes = _build_row_boxes(groups, pdf if pdf and _has_table_words(groups) else None)
    for row in build_table_rows(groups):
        block = row.part.block
        first_id = block_ids[row.group.parts[0].block.seq]
        # 행 좌표를 못 맞추면 그 쪽 표 상자로 대신한다(표 상자 + 행 번호, P2 ⑥)
        boxes = row_boxes.get(block.seq)
        row_box = boxes[row.grid_index] if boxes else None
        add(
            Clause(
                clause_id=f"{first_id}-r{row.row_index:03d}",
                document_id=document_id,
                locator_kind=LocatorKind.PDF_TABLE_ROW,
                page_index=block.page_index,
                printed_page=block.printed_page,
                bbox=row_box or block.bbox,
                table_index=row.group.table_index,
                parent_clause_id=block_ids[block.seq],
                row_index=row.row_index,
                row_coord_source=_row_coord_source(row_box, block.bbox),
                text=row.text,
                section_path=list(block.section_path),
                clause_kind=classify_clause_kind(block.section_path),
                topic=_topic(block.section_path),
                text_hash=build_text_hash(" ".join(row.cells)),
            ),
            ClauseExtra(category="table_row", row_cells=row.cells, short_text=row.short_text),
        )
    return clauses, extras


def _has_table_words(groups: list[TableGroup]) -> bool:
    return any(part.block.words and part.block.bbox for g in groups for part in g.parts)


def _build_row_boxes(
    groups: list[TableGroup], pdf: bytes | None
) -> dict[int, list[list[float] | None]]:
    """표 블록(seq) → part.rows 순서의 행 상자. 단어·표 상자가 없는 표는 넣지 않는다."""
    rulings = PdfRulings(pdf)
    boxes: dict[int, list[list[float] | None]] = {}
    try:
        for group in groups:
            for part in group.parts:
                block = part.block
                if not block.words or not block.bbox or block.page_index is None:
                    continue
                lines = rulings.for_table(block.page_index, block.bbox)
                boxes[block.seq] = build_row_boxes(block.words, part.rows, block.bbox, lines)
    finally:
        rulings.close()
    return boxes


def _row_coord_source(
    row_box: list[float] | None, table_bbox: list[float] | None
) -> RowCoordSource | None:
    if row_box:
        return RowCoordSource.WORDS
    return RowCoordSource.TABLE if table_bbox else None


def _make_clause(
    clause_id: str, document_id: str, kind: LocatorKind, block: Block, text: str
) -> Clause:
    return Clause(
        clause_id=clause_id,
        document_id=document_id,
        locator_kind=kind,
        page_index=block.page_index,
        printed_page=block.printed_page,
        bbox=block.bbox,
        text=text,
        section_path=list(block.section_path),
        clause_kind=classify_clause_kind(block.section_path),
        topic=_topic(block.section_path),
        text_hash=build_text_hash(text),
    )


_DIRECT_FORMATS = {FileFormat.HWP: "hwp", FileFormat.HWPX: "hwpx"}


def _split_document(document: Document, content: bytes) -> tuple[list[PdfChunk], str]:
    """Upstage에 보낼 조각과 파일 확장자. PDF는 쪽 상한으로 나눈다."""
    if document.file_format in _DIRECT_FORMATS:
        # 쪽 수는 응답에서 센다(0으로 두고 parse_document가 채운다)
        return [PdfChunk(0, 0, content)], _DIRECT_FORMATS[document.file_format]
    if document.file_format != FileFormat.PDF:
        raise DocumentParseError(
            ProcessingFailureDetail.PARSE_FAILED, f"파싱하지 않는 형식 {document.file_format}"
        )
    try:
        return split_pdf(content), "pdf"
    except EncryptedPdfError as e:
        raise DocumentParseError(ProcessingFailureDetail.ENCRYPTED_PDF, str(e)) from e
    except PdfOpenError as e:
        raise DocumentParseError(ProcessingFailureDetail.PARSE_FAILED, str(e)) from e


def _fetch_chunks(
    content_hash: str, chunks: list[PdfChunk], upstage: UpstageParser, suffix: str
) -> dict[str, Any]:
    """조각마다 Upstage를 부르고, 응답 요소의 page를 원본 쪽으로 되돌려 하나로 합친다."""
    merged: dict[str, Any] = {"elements": [], "usage": {"pages": 0}, "chunks": []}
    for chunk in chunks:
        response = upstage.fetch_parse_result(
            f"{content_hash[:16]}.{suffix}", chunk.content, UPSTAGE_FORM
        )
        for element in response.get("elements") or []:
            if isinstance(element.get("page"), int):
                element["page"] += chunk.first_page_index
            merged["elements"].append(element)
        merged["usage"]["pages"] += (response.get("usage") or {}).get("pages") or 0
        merged.setdefault("model", response.get("model"))
        merged.setdefault("api", response.get("api"))
        merged["chunks"].append(
            {"first_page_index": chunk.first_page_index, "page_count": chunk.page_count}
        )
    return merged


def _topic(section_path: list[str]) -> str:
    return section_path[-1] if section_path else ""


def _dump(value: dict[str, Any]) -> bytes:
    return json.dumps(value, ensure_ascii=False).encode("utf-8")

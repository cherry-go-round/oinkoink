"""공고 1건 처리(파이프라인 P0~P7): 문서 → 파싱 → P2c → 묶기 → 추출 → 검증 → P6b → 저장.

단계 코드는 각 폴더에 있고 여기는 순서와 실패 처리만 맡는다(worker/README.md).
- 공고문 파싱 실패 → FAILED 차수로 저장한다(processing_failure_detail). 이전 차수·버전은 그대로다.
  공고문이 아닌 문서(Q&A·별표)의 파싱 실패는 그 문서만 빼고 계속한다(그 문서를 가리키는 참조는
  REF_UNRESOLVED가 된다).
- 외부 호출(Upstage·GMS)이 재시도 뒤에도 일시 오류이거나, 공고당 크레딧 상한을 넘으면 저장하지
  않고 미룬다(DEFERRED). 다음 배치가 처음부터 다시 한다. Upstage 응답은 S3에 남아
  다시 부르지 않는다.
- 다시 보내도 같은 외부 오류(400·401 등)는 그대로 올린다. 배치를 멈출지는 배치 흐름이 정한다.
- 저장(228)은 트랜잭션 1개라 중간에 실패하면 아무 행도 남지 않는다.
처리 기록(묶음·호출·검증 보고)은 S3 `runs/{notice_version_id}/{rule_revision}/report.json`에 둔다.
"""

from __future__ import annotations

import hashlib
import json
import logging
from collections.abc import Callable
from dataclasses import dataclass, field
from datetime import date, datetime
from enum import StrEnum
from typing import Any

import anthropic

from oinkoink_ai.core.errors import ExternalServiceError
from oinkoink_ai.extract import SourceDocument, build_bundles, extract_rules
from oinkoink_ai.extract.bundles import relabel_clause_kinds
from oinkoink_ai.extract.notice_prep import NoticeMeta, NoticePrep, build_notice_prep
from oinkoink_ai.extract.rules import BundleExtraction
from oinkoink_ai.parse.document import DocumentParseError, ParseResult, UpstageParser
from oinkoink_ai.parse.document import parse_document as parse_document_with_upstage
from oinkoink_ai.schema.codes import (
    Agency,
    CollectStatus,
    DocTableStatus,
    DocumentKind,
    FileFormat,
    GroupingBasis,
    HouseFixing,
    LegalType,
    NoticeDateCertainty,
    PostStatus,
    ProcessingFailureDetail,
    ProcessingStatus,
    SupplyFrame,
    ValidationStatus,
)
from oinkoink_ai.schema.models import SCHEMA_VERSION, Clause, Document, NoticeVersion
from oinkoink_ai.schema.result import ExtractionResult
from oinkoink_ai.store.notice_store import SavedRevision
from oinkoink_ai.store.object_store import ObjectStore
from oinkoink_ai.validate import ClauseIndex, create_bundle_validator, validate_bundle_extraction
from oinkoink_ai.validate.finalize import BundleValidation
from oinkoink_ai.validate.notice_finish import NoticeValidation, validate_notice_extraction

logger = logging.getLogger(__name__)

_DOC_TABLE_WORDS = ("제출서류", "구비서류", "접수서류")
_EXTENSIONS = {
    FileFormat.PDF: "pdf",
    FileFormat.HWP: "hwp",
    FileFormat.HWPX: "hwpx",
    FileFormat.XLS: "xls",
    FileFormat.XLSX: "xlsx",
    FileFormat.ZIP: "zip",
    FileFormat.OTHER: "bin",
}


@dataclass(frozen=True)
class SourceFile:
    """수집한 파일 1개(수집기 279가 넘긴다)."""

    document_kind: DocumentKind
    file_format: FileFormat
    source_label: str  # 원문 파일명
    source_url: str
    content: bytes
    source_category_label: str | None = None  # 기관 첨부 분류 라벨
    added_by_retry: bool | None = None


@dataclass(frozen=True)
class NoticeSource:
    """공고 버전 1개의 수집 결과. 수집기(279)와 `run-local` 목록 파일이 이 모양을 만든다."""

    notice_id: str  # N-…
    notice_version_id: str  # NV-…
    agency: Agency
    source_notice_ids: list[str]
    source_post_key: str
    post_url: str
    title: str
    posted_on: date
    collected_at: datetime
    supply_frame: SupplyFrame
    legal_type: LegalType
    product_key: str
    files: list[SourceFile]
    version_no: int = 1
    previous_version_id: str | None = None
    revision_reason: str | None = None
    post_snapshot_hash: str | None = None
    post_status: PostStatus = PostStatus.ACTIVE
    grouping_basis: GroupingBasis = GroupingBasis.NONE
    house_fixing: HouseFixing | None = None
    rule_revision: int = 0


class RunStatus(StrEnum):
    SAVED = "SAVED"  # 저장함(FAILED 차수 포함)
    DEFERRED = "DEFERRED"  # 저장하지 않고 다음 배치로 미룸


@dataclass
class NoticeRunResult:
    status: RunStatus
    result: ExtractionResult | None = None
    saved: SavedRevision | None = None
    est_credits: int = 0
    reason: str | None = None  # DEFERRED·FAILED 이유
    report: dict[str, Any] = field(default_factory=dict)


class CreditLimitExceededError(RuntimeError):
    """공고당 크레딧 상한을 넘었다. 남은 묶음을 부르지 않는다."""


type ParseFn = Callable[[Document, bytes], ParseResult]
type SaveFn = Callable[[ExtractionResult], SavedRevision]


@dataclass
class PipelineDeps:
    """외부 의존. 테스트는 가짜 파싱·LLM·저장을 넘긴다."""

    store: ObjectStore
    llm: anthropic.Anthropic
    model: str
    parse: ParseFn
    save: SaveFn | None = None  # None이면 저장하지 않고 결과만 돌려준다(run-local 확인용)
    credit_limit: int = 20000
    max_attempts: int = 3


def build_upstage_parse(upstage: UpstageParser, store: ObjectStore) -> ParseFn:
    """실제 파싱(Upstage + S3 재사용)을 `ParseFn` 모양으로."""

    def parse(document: Document, content: bytes) -> ParseResult:
        return parse_document_with_upstage(document, content, upstage=upstage, store=store)

    return parse


def run_notice(source: NoticeSource, deps: PipelineDeps) -> NoticeRunResult:
    """공고 버전 1개를 끝까지 처리한다.

    미룰 일시 오류는 DEFERRED로 돌려주고 예외로 올리지 않는다.
    """
    try:
        return _run(source, deps)
    except CreditLimitExceededError as error:
        logger.warning("%s 크레딧 상한으로 미룸: %s", source.notice_version_id, error)
        return NoticeRunResult(RunStatus.DEFERRED, reason=str(error))
    except ExternalServiceError as error:
        if not error.retryable:
            raise
        logger.warning("%s 외부 일시 오류로 미룸: %s", source.notice_version_id, error)
        return NoticeRunResult(RunStatus.DEFERRED, reason=str(error))


def _run(source: NoticeSource, deps: PipelineDeps) -> NoticeRunResult:
    version_id = source.notice_version_id
    documents = [
        _save_raw(file, version_id, source.collected_at, deps.store) for file in source.files
    ]
    report: dict[str, Any] = {"notice_version_id": version_id, "documents": [], "bundles": []}

    parsed: list[tuple[Document, ParseResult]] = []
    for document, file in zip(documents, source.files, strict=True):
        try:
            result = deps.parse(document, file.content)
        except DocumentParseError as error:
            report["documents"].append(
                {"document_id": document.document_id, "failure": str(error.failure_detail)}
            )
            if document.document_kind == DocumentKind.NOTICE:
                return _save_failed(source, documents, error.failure_detail, report, deps)
            logger.warning("%s 파싱 실패, 그 문서만 뺀다: %s", document.document_id, error)
            continue
        parsed.append((document, result))
        report["documents"].append(
            {
                "document_id": document.document_id,
                "pages": result.page_count,
                "reused": result.reused,
            }
        )

    # 공고문을 먼저 둔다(묶기의 기준 문서). 공고문이 없으면 조항을 만들 수 없다
    parsed.sort(key=lambda pair: pair[0].document_kind != DocumentKind.NOTICE)
    if not parsed or parsed[0][0].document_kind != DocumentKind.NOTICE:
        return _save_failed(source, documents, ProcessingFailureDetail.PARSE_FAILED, report, deps)
    results = {d.document_id: r for d, r in parsed}
    documents = [_with_parse_result(d, results.get(d.document_id)) for d in documents]
    sources = [SourceDocument(d.document_kind, r.clauses, r.extras) for d, r in parsed]
    notice, related = sources[0], sources[1:]

    meta = NoticeMeta(version_id, source.title, source.posted_on, source.supply_frame)
    prep = build_notice_prep(notice, meta)
    bundles = build_bundles(notice, related)
    validate = create_bundle_validator(sources)
    index = ClauseIndex(sources)
    track_lines = [f"{t.natural_key}: {t.source_label}" for t in prep.apply_tracks]

    validations: list[BundleValidation] = []
    track_labels: dict[str, str] = {}
    spent = 0
    for bundle in bundles:
        if not bundle.is_extract_target:
            continue
        if spent >= deps.credit_limit:
            raise CreditLimitExceededError(
                f"{spent}/{deps.credit_limit} (다음 묶음 {bundle.bundle_id})"
            )
        extraction = extract_rules(
            bundle,
            llm=deps.llm,
            model=deps.model,
            notice_version_id=version_id,
            validate=validate,
            track_lines=track_lines,
            max_attempts=deps.max_attempts,
        )
        spent += extraction.est_credits
        track_labels.update(extraction.track_labels)
        validation = validate_bundle_extraction(
            extraction, bundle, index, notice_version_id=version_id
        )
        validations.append(validation)
        report["bundles"].append(_describe_bundle(bundle.bundle_id, extraction, validation))
        _save_llm_record(deps.store, source, bundle.bundle_id, bundle.section_path, extraction)

    finished = validate_notice_extraction(validations, track_labels, prep)
    all_clauses = [clause for _, r in parsed for clause in r.clauses]
    clauses = relabel_clause_kinds(all_clauses, bundles)
    result = _build_result(source, documents, clauses, prep, finished)
    report.update(
        est_credits=spent,
        processing_status=str(result.notice_version[0].processing_status),
        rule_count=len(result.rule),
        notice_marks=finished.marks,
        unmatched_track_rule_ids=finished.unmatched_track_rule_ids,
    )
    return _finish(result, report, spent, deps)


def _save_raw(
    file: SourceFile, version_id: str, collected_at: datetime, store: ObjectStore
) -> Document:
    """원본 파일을 S3 `raw/{content_hash}.{확장자}`에 한 번만 두고 문서 행을 만든다."""
    content_hash = hashlib.sha256(file.content).hexdigest()
    key = f"raw/{content_hash}.{_EXTENSIONS[file.file_format]}"
    if not store.has_object(key):
        store.save_object(key, file.content, "application/octet-stream")
    return Document(
        document_id=f"DOC-{content_hash[:16]}",
        notice_version_id=version_id,
        document_kind=file.document_kind,
        file_format=file.file_format,
        source_label=file.source_label,
        source_category_label=file.source_category_label,
        source_url=file.source_url,
        s3_key=key,
        content_hash=content_hash,
        collected_at=collected_at,
        added_by_retry=file.added_by_retry,
    )


def _with_parse_result(document: Document, result: ParseResult | None) -> Document:
    if result is None:
        return document
    return document.model_copy(
        update={"page_count": result.page_count, "parse_result_s3_key": result.parse_result_key}
    )


def _build_result(
    source: NoticeSource,
    documents: list[Document],
    clauses: list[Clause],
    prep: NoticePrep,
    finished: NoticeValidation,
) -> ExtractionResult:
    unresolved = any(r.validation_status == ValidationStatus.UNRESOLVED for r in finished.rules)
    status = ProcessingStatus.PARTIALLY_UNRESOLVED if unresolved else ProcessingStatus.COMPLETE
    has_doc_table = any(
        word in title for c in clauses for title in c.section_path for word in _DOC_TABLE_WORDS
    )
    version = _build_version(
        source,
        notice_date=prep.notice_date,
        certainty=prep.notice_date_certainty,
        status=status,
        failure=None,
        doc_table=DocTableStatus.PRESENT if has_doc_table else DocTableStatus.ABSENT,
    )
    return ExtractionResult(
        notice_version=[version],
        document=documents,
        clause=_with_revision(clauses, source.rule_revision),
        apply_track=prep.apply_tracks,
        recruit_group=prep.recruit_groups,
        recruit_unit=prep.recruit_units,
        rule=finished.rules,
        household_scope=finished.household_scopes,
        lookup_table=finished.lookup_tables,
    )


def _with_revision(clauses: list[Clause], revision: int) -> list[Clause]:
    """조항 차수는 "처음 생긴 차수"다.

    저장이 이미 있는 조항은 다시 넣지 않으므로 지금 차수를 단다.
    """
    return [
        c if c.rule_revision == revision else c.model_copy(update={"rule_revision": revision})
        for c in clauses
    ]


def _build_version(
    source: NoticeSource,
    *,
    notice_date: date,
    certainty: NoticeDateCertainty,
    status: ProcessingStatus,
    failure: ProcessingFailureDetail | None,
    doc_table: DocTableStatus,
) -> NoticeVersion:
    return NoticeVersion(
        notice_version_id=source.notice_version_id,
        notice_id=source.notice_id,
        version_no=source.version_no,
        previous_version_id=source.previous_version_id,
        is_current=True,
        agency=source.agency,
        source_notice_ids=source.source_notice_ids,
        source_post_key=source.source_post_key,
        post_url=source.post_url,
        post_snapshot_hash=source.post_snapshot_hash,
        post_status=source.post_status,
        grouping_basis=source.grouping_basis,
        revision_reason=source.revision_reason,
        title=source.title,
        supply_frame=source.supply_frame,
        house_fixing=source.house_fixing,
        legal_type=source.legal_type,
        product_key=source.product_key,
        doc_table_status=doc_table,
        notice_date=notice_date,
        notice_date_certainty=certainty,
        collect_status=CollectStatus.COMPLETE,
        processing_status=status,
        processing_failure_detail=failure,
        is_revision=source.version_no > 1,
        schema_version=SCHEMA_VERSION,
        rule_revision=source.rule_revision,
    )


def _save_failed(
    source: NoticeSource,
    documents: list[Document],
    failure: ProcessingFailureDetail,
    report: dict[str, Any],
    deps: PipelineDeps,
) -> NoticeRunResult:
    """공고문을 조항으로 만들지 못했다: 문서만 든 FAILED 차수(공개하지 않음)."""
    version = _build_version(
        source,
        notice_date=source.posted_on,
        certainty=NoticeDateCertainty.NEEDS_REVIEW,
        status=ProcessingStatus.FAILED,
        failure=failure,
        doc_table=DocTableStatus.EXTRACT_FAILED,
    )
    result = ExtractionResult(notice_version=[version], document=documents)
    report.update(processing_status=str(ProcessingStatus.FAILED), failure=str(failure))
    run = _finish(result, report, 0, deps)
    run.reason = str(failure)
    return run


def _finish(
    result: ExtractionResult, report: dict[str, Any], spent: int, deps: PipelineDeps
) -> NoticeRunResult:
    version = result.notice_version[0]
    key = f"runs/{version.notice_version_id}/{version.rule_revision}/report.json"
    deps.store.save_object(
        key, json.dumps(report, ensure_ascii=False, default=str).encode("utf-8"), "application/json"
    )
    saved = deps.save(result) if deps.save is not None else None
    logger.info(
        "notice %s %s 규칙 %d 추정 %d크레딧",
        version.notice_version_id,
        version.processing_status,
        len(result.rule),
        spent,
    )
    return NoticeRunResult(
        RunStatus.SAVED, result=result, saved=saved, est_credits=spent, report=report
    )


def _save_llm_record(
    store: ObjectStore,
    source: NoticeSource,
    bundle_id: str,
    section_path: list[str],
    extraction: BundleExtraction,
) -> None:
    """묶음의 GMS 출력 원본을 처리 기록에 남긴다. 모양은 tests/fixtures/llm_outputs/와 같다.

    공개 공고문을 구조화한 결과라 개인정보가 없다. 다시 돌리지 않고 변환·검증을 재현하는 데 쓴다.
    """
    calls = extraction.calls
    record = {
        "bundle_id": bundle_id,
        "section_path": section_path,
        "model": calls[0].model if calls else None,
        "prompt_version": calls[0].prompt_version if calls else None,
        "attempts": [
            {
                "stop_reason": c.stop_reason,
                "usage": {"input_tokens": c.input_tokens, "output_tokens": c.output_tokens},
                "request_id": c.request_id,
                "output": c.output,
            }
            for c in calls
        ],
    }
    key = f"runs/{source.notice_version_id}/{source.rule_revision}/llm/{bundle_id}.json"
    store.save_object(
        key, json.dumps(record, ensure_ascii=False, indent=2).encode("utf-8"), "application/json"
    )


def _describe_bundle(
    bundle_id: str, extraction: BundleExtraction, validation: BundleValidation
) -> dict[str, Any]:
    return {
        "bundle_id": bundle_id,
        "rules": len(validation.rules),
        "attempts": validation.attempts,
        "failures": [f.describe() for f in validation.failures],
        "marks": validation.marks,
        "retry_error": extraction.retry_error,
        "calls": [
            {
                "attempt": c.attempt,
                "input_tokens": c.input_tokens,
                "output_tokens": c.output_tokens,
                "est_credits": c.est_credits,
                "seconds": c.seconds,
                "request_id": c.request_id,
                "prompt_version": c.prompt_version,
            }
            for c in extraction.calls
        ],
    }

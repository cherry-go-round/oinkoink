"""공고 1건 처리(파이프라인 P0~P7): 문서 → 파싱 → P2c → 묶기 → 추출 → 검증 → P6b → 저장.

단계 코드는 각 폴더에 있고 여기는 순서와 실패 처리만 맡는다(worker/README.md).
- 추출은 조건 묶음(규칙·세대범위·값참조표), 데이터 묶음(모집단위·공급 배정·임대조건·일정, 230),
  선정방식 묶음(공고당 1개, 230), 서류 절, 전환 기준·중복 제한·공고 행동 묶음(공고당 1개씩, 286)을
  부른다. 크레딧 상한은 모두 합쳐 본다.
- 공고문 파싱 실패 → FAILED 차수로 저장한다(processing_failure_detail). 이전 차수·버전은 그대로다.
  공고문이 아닌 문서(Q&A·별표)의 파싱 실패는 그 문서만 빼고 계속한다(그 문서를 가리키는 참조는
  REF_UNRESOLVED가 된다).
- 외부 호출(Upstage·GMS)이 재시도 뒤에도 일시 오류이거나, 공고당 크레딧 상한을 넘으면 저장하지
  않고 미룬다(DEFERRED). 다음 배치가 처음부터 다시 한다. Upstage 응답은 S3에 남아
  다시 부르지 않는다.
- 다시 보내도 같은 외부 오류(400·401 등)는 그대로 올린다. 배치를 멈출지는 배치 흐름이 정한다.
- 저장(228)은 트랜잭션 1개라 중간에 실패하면 아무 행도 남지 않는다.
- Claude API 직접 호출(515, `deps.batch`): 처리 전에 Message Batch 회차로 LLM 기록을 채우고
  (`worker/llm_batch.py`), 평소처럼 한 번 더 돌려 기록을 읽는다. 회차 크레딧을 공고 크레딧에
  더하고 처리 기록 `batch`에 남긴다. 크레딧이 떨어지면 그 공고부터 그날 처리를 GMS
  (`deps.fallback_llm`)로 한다. 서버 배치는 공고 여러 건의 회차를 먼저 함께 채우고
  (`fill_notice_batches`, 529) 공고마다 그 결과를 넘겨 처리한다(`run_notice(..., fill=)`).
처리 기록(묶음·호출·검증 보고)은 S3 `runs/{notice_version_id}/{rule_revision}/report.json`에 둔다.
"""

from __future__ import annotations

import hashlib
import json
import logging
from collections.abc import Callable, Mapping, Sequence
from dataclasses import dataclass, field, replace
from datetime import date, datetime
from enum import StrEnum
from typing import Any

import anthropic

from oinkoink_ai.core.errors import ExternalServiceError
from oinkoink_ai.extract import (
    SourceDocument,
    build_bundles,
    extract_conversion_rules,
    extract_data_objects,
    extract_documents,
    extract_duplicate_restrictions,
    extract_jeonse_criteria,
    extract_lease_terms,
    extract_notice_actions,
    extract_rules,
    extract_selection_methods,
)
from oinkoink_ai.extract.bundles import (
    ACTIONS_BUNDLE_ID,
    CONVERSION_BUNDLE_ID,
    DOC_BUNDLE_PREFIX,
    DUPLICATE_BUNDLE_ID,
    JEONSE_BUNDLE_ID,
    LEASE_BUNDLE_ID,
    SELECTION_BUNDLE_ID,
    Bundle,
    relabel_clause_kinds,
)
from oinkoink_ai.extract.houses import HouseBuild, build_houses, list_house_rents
from oinkoink_ai.extract.jeonse import ConvertedJeonse, set_jeonse_criteria
from oinkoink_ai.extract.lease import ConvertedLease, set_lease_terms
from oinkoink_ai.extract.notice_lines import set_notice_line_values
from oinkoink_ai.extract.notice_prep import (
    MIN_MISSING_TIERS,
    NoticeMeta,
    NoticePrep,
    build_notice_prep,
    list_missing_tiers,
)
from oinkoink_ai.extract.rules import BundleExtraction, DataExtraction, DocExtraction
from oinkoink_ai.extract.schedule_pattern import build_schedule_pattern
from oinkoink_ai.extract.unit_locations import set_unit_locations
from oinkoink_ai.extract.unit_tables import build_table_allocations, set_unit_table_values
from oinkoink_ai.parse.document import DocumentParseError, ParseResult, UpstageParser
from oinkoink_ai.parse.document import parse_document as parse_document_with_upstage
from oinkoink_ai.schema.codes import (
    Agency,
    ClauseKind,
    CollectStatus,
    DocTableStatus,
    DocumentKind,
    EffectKind,
    FileFormat,
    GroupingBasis,
    HouseFixing,
    LegalType,
    NoticeDateCertainty,
    PostStatus,
    ProcessingFailureDetail,
    ProcessingStatus,
    SchedulePattern,
    SupplyFrame,
    ValidationStatus,
)
from oinkoink_ai.schema.models import (
    SCHEMA_VERSION,
    Clause,
    Document,
    NoticeVersion,
    Rule,
    SelectionMethod,
)
from oinkoink_ai.schema.result import ExtractionResult
from oinkoink_ai.store.notice_store import SavedRevision
from oinkoink_ai.store.object_store import RAW_EXTENSIONS, ObjectStore, build_raw_key
from oinkoink_ai.validate import ClauseIndex, create_bundle_validator, validate_bundle_extraction
from oinkoink_ai.validate.adult_exceptions import align_adult_exceptions
from oinkoink_ai.validate.checks import (
    create_data_validator,
    create_doc_validator,
    list_notice_totals,
)
from oinkoink_ai.validate.eligibility_rules import align_eligibility_rules
from oinkoink_ai.validate.finalize import BundleValidation
from oinkoink_ai.validate.gated_fields import align_gated_fields
from oinkoink_ai.validate.house_types import align_house_types
from oinkoink_ai.validate.notice_data import (
    NoticeData,
    align_waitlist_allocations,
    drop_whole_unit_allocations,
    finish_notice_data,
)
from oinkoink_ai.validate.notice_docs import finish_notice_docs
from oinkoink_ai.validate.notice_finish import NoticeValidation, validate_notice_extraction
from oinkoink_ai.validate.points_duplicates import align_points_duplicates
from oinkoink_ai.validate.recruit_region import align_recruit_regions
from oinkoink_ai.worker.convert_pdf import PdfConverter, attach_converted_pdfs, with_converted_key
from oinkoink_ai.worker.llm_batch import (
    BatchFill,
    BatchFiller,
    CollectingLLM,
    CreditExhaustedError,
)
from oinkoink_ai.worker.unit_merge import merge_split_recruit_units

logger = logging.getLogger(__name__)

_DOC_TABLE_WORDS = ("제출서류", "구비서류", "접수서류")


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
    # 정정 여부. 없으면 `version_no > 1`이다. 원공고를 못 찾은 정정 글은 버전 1이어도 참이다(368)
    is_revision: bool | None = None
    post_snapshot_hash: str | None = None
    post_status: PostStatus = PostStatus.ACTIVE
    grouping_basis: GroupingBasis = GroupingBasis.NONE
    house_fixing: HouseFixing | None = None
    rule_revision: int = 0
    collect_status: CollectStatus = CollectStatus.COMPLETE
    # 파싱하지 않고 문서 행으로만 남기는 첨부(양식·단지 이미지·받지 않은 카탈로그, 294)
    extra_documents: list[Document] = field(default_factory=list)


class RunStatus(StrEnum):
    SAVED = "SAVED"  # 저장함(FAILED 차수 포함)
    DEFERRED = "DEFERRED"  # 저장하지 않고 다음 배치로 미룸
    DRY_RUN = "DRY_RUN"  # 묶음 나누기까지만 했다. GMS를 부르지 않았다(499 개발셋)


@dataclass
class NoticeRunResult:
    status: RunStatus
    result: ExtractionResult | None = None
    saved: SavedRevision | None = None
    est_credits: int = 0
    reason: str | None = None  # DEFERRED·FAILED 이유
    report: dict[str, Any] = field(default_factory=dict)


class CreditLimitExceededError(RuntimeError):
    """공고당 크레딧 상한을 넘었다. 남은 묶음을 부르지 않는다. `spent`는 이미 쓴 추정 크레딧."""

    def __init__(self, message: str, spent: int):
        super().__init__(message)
        self.spent = spent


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
    # 공고당 크레딧 상한 = credit_base + credit_per_page × 파싱한 문서 쪽수(230).
    # credit_limit을 주면 쪽수와 상관없이 그 값을 쓴다(run-local --credit-limit·테스트)
    credit_base: int = 2000
    credit_per_page: int = 500
    credit_limit: int | None = None
    max_attempts: int = 3
    dry_run: bool = False  # 참이면 묶음 나누기까지만 하고 묶음표를 처리 기록에 남긴다(499)
    # Claude API 직접 호출(515). batch가 있으면 처리 전에 Message Batch 회차로 LLM 기록을 채운다.
    # 크레딧이 떨어지면 llm을 fallback_llm(GMS)으로 바꾸고 batch를 끈다(그날 남은 공고도 GMS)
    batch: BatchFiller | None = None
    fallback_llm: Any = None
    # HWP·HWPX를 보기용 PDF로 바꾸는 함수(523). 서버 배치만 넘긴다. 없으면 원본을 그대로 파싱한다.
    # 진짜 저장소를 쥔 함수라 회차 모으기(쓰기를 버리는 저장소)에서도 PDF가 남는다(531)
    convert_pdf: PdfConverter | None = None

    def find_credit_limit(self, pages: int) -> int:
        if self.credit_limit is not None:
            return self.credit_limit
        return self.credit_base + self.credit_per_page * pages


def build_upstage_parse(upstage: UpstageParser, store: ObjectStore) -> ParseFn:
    """실제 파싱(Upstage + S3 재사용)을 `ParseFn` 모양으로."""

    def parse(document: Document, content: bytes) -> ParseResult:
        return parse_document_with_upstage(document, content, upstage=upstage, store=store)

    return parse


def run_notice(
    source: NoticeSource, deps: PipelineDeps, *, fill: BatchFill | None = None
) -> NoticeRunResult:
    """공고 버전 1개를 끝까지 처리한다.

    미룰 일시 오류는 DEFERRED로 돌려주고 예외로 올리지 않는다. `fill`(`fill_notice_batches`로 미리
    채운 이 공고의 결과)을 주면 회차를 다시 채우지 않는다.
    """
    try:
        if deps.batch is None or deps.dry_run:
            run = _run(source, deps)
            if fill is not None:  # 회차를 채운 뒤 크레딧이 떨어져 GMS로 넘어갔다. 회차 몫도 센다
                run.est_credits += fill.est_credits
            return run
        return _run_with_batches(source, deps, deps.batch, fill)
    except CreditExhaustedError as error:
        if deps.fallback_llm is None:
            logger.warning("%s Claude API 크레딧 부족, GMS가 없어 미룸", source.notice_version_id)
            return NoticeRunResult(RunStatus.DEFERRED, reason=f"크레딧 부족: {error}")
        logger.warning("Claude API 크레딧 부족, 오늘 남은 처리는 GMS로 한다: %s", error)
        deps.llm, deps.batch, deps.fallback_llm = deps.fallback_llm, None, None
        return run_notice(source, deps)
    except CreditLimitExceededError as error:
        logger.warning("%s 크레딧 상한으로 미룸: %s", source.notice_version_id, error)
        return NoticeRunResult(RunStatus.DEFERRED, est_credits=error.spent, reason=str(error))
    except ExternalServiceError as error:
        if not error.retryable:
            raise
        logger.warning("%s 외부 일시 오류로 미룸: %s", source.notice_version_id, error)
        return NoticeRunResult(RunStatus.DEFERRED, reason=str(error))


def fill_notice_batches(
    sources: Mapping[str, Callable[[], NoticeSource]], deps: PipelineDeps, batch: BatchFiller
) -> dict[str, BatchFill]:
    """공고 여러 건의 LLM 기록을 회차를 합쳐 채운다(529). 이름 → 그 공고의 결과.

    공고는 만드는 함수로 받는다. 모으기 회차마다 다시 만들어, 첨부를 한꺼번에 들고 있지 않는다.
    """
    collects = {
        name: lambda llm, build=build: _collect(build(), deps, llm)
        for name, build in sources.items()
    }
    return batch.fill_many(collects)


def _collect(source: NoticeSource, deps: PipelineDeps, llm: CollectingLLM) -> int | None:
    """모으기 1회. 저장·처리 기록을 남기지 않는다(마지막 실행이 남긴다). 공고 크레딧 상한을 준다."""
    dry = replace(deps, llm=llm, save=None, store=ReadOnlyStore(deps.store), batch=None)
    return _run(source, dry).report.get("credit_limit")


def _run_with_batches(
    source: NoticeSource, deps: PipelineDeps, batch: BatchFiller, fill: BatchFill | None
) -> NoticeRunResult:
    """Message Batch 회차로 LLM 기록을 채운 뒤 평소처럼 처리한다(515)."""
    if fill is None:
        fill = batch.fill(lambda llm: _collect(source, deps, llm))
    if fill.is_over_limit:
        message = f"배치 {fill.est_credits}/{fill.credit_limit}"
        logger.warning("%s 크레딧 상한으로 미룸: %s", source.notice_version_id, message)
        run = NoticeRunResult(RunStatus.DEFERRED, est_credits=fill.est_credits, reason=message)
        run.report["batch"] = fill.to_report()
        return run
    # 처리 기록(report.json)에 회차를 함께 남긴다
    run = _run(source, deps, batch_report=fill.to_report())
    run.est_credits += fill.est_credits
    return run


class ReadOnlyStore:
    """읽기는 그대로, 쓰기는 버리는 저장소(모으기 회차용)."""

    def __init__(self, store: ObjectStore):
        self._store = store

    def has_object(self, key: str) -> bool:
        return self._store.has_object(key)

    def get_object(self, key: str) -> bytes:
        return self._store.get_object(key)

    def save_object(self, key: str, body: bytes, content_type: str) -> None:
        return None


@dataclass
class PreparedNotice:
    """파싱·P2c 준비·묶기까지 마친 공고(652). 추출 전 단계라 GMS를 부르지 않았다."""

    source: NoticeSource
    documents: list[Document]
    parsed: list[tuple[Document, ParseResult]]
    sources: list[SourceDocument]
    prep: NoticePrep
    bundles: list[Bundle]
    index: ClauseIndex
    track_lines: list[str]
    credit_limit: int
    report: dict[str, Any]


def prepare_notice(
    source: NoticeSource, deps: PipelineDeps, *, batch_report: dict[str, Any] | None = None
) -> PreparedNotice | NoticeRunResult:
    """원본 저장·PDF 바꾸기·파싱·P2c 준비·경로 붕괴 검사·묶기. 실패면 저장한 `NoticeRunResult`.

    `_run`과 서류만 다시 부르기(`worker.reextract_docs`)가 같이 쓴다.
    """
    version_id = source.notice_version_id
    documents = [
        _save_raw(file, version_id, source.collected_at, deps.store) for file in source.files
    ]
    converted: dict[str, bytes] = {}  # 문서 id → 바꾼 PDF. 그 PDF로 파싱한다(근거 좌표 = 뷰어 PDF)
    if deps.convert_pdf is not None:
        source = replace(
            source,
            extra_documents=attach_converted_pdfs(
                source.extra_documents, deps.store, deps.convert_pdf
            ),
        )
        for index, (document, file) in enumerate(zip(documents, source.files, strict=True)):
            pdf = deps.convert_pdf(document, file.content)
            if pdf is not None:
                converted[document.document_id] = pdf
                documents[index] = with_converted_key(document)
    report: dict[str, Any] = {"notice_version_id": version_id, "documents": [], "bundles": []}
    if batch_report is not None:
        report["batch"] = batch_report

    parsed: list[tuple[Document, ParseResult]] = []
    for document, file in zip(documents, source.files, strict=True):
        try:
            pdf = converted.get(document.document_id)
            if pdf is None:
                result = deps.parse(document, file.content)
            else:
                result = deps.parse(_as_converted_pdf(document, pdf), pdf)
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
    missing = list_missing_tiers(notice.clauses, prep.apply_tracks)
    report["missing_tiers"] = missing
    if len(missing) >= MIN_MISSING_TIERS and not deps.dry_run:
        # 원문 계층이 경로로 잡히지 않았다. 추출하면 계층별 요건이 한 경로에 AND로 걸려 잘못된
        # 지원 불가가 공개된다. GMS를 부르기 전에 멈춘다(510, 제목 판정 511 뒤 재처리)
        logger.warning("%s 경로 붕괴(없는 계층 %s), 추출하지 않음", version_id, missing)
        return _save_failed(source, documents, ProcessingFailureDetail.EXTRACT_FAILED, report, deps)
    bundles = build_bundles(notice, related, supply_frame=source.supply_frame)
    index = ClauseIndex(sources)
    track_lines = [f"{t.natural_key}: {t.source_label}" for t in prep.apply_tracks]
    # 주택목록 PDF는 주택을 읽지 못해(514) 크레딧 상한 쪽수에 넣지 않는다(512: SH 299476 38쪽)
    credit_limit = deps.find_credit_limit(
        sum(r.page_count or 0 for d, r in parsed if d.document_kind != DocumentKind.HOUSE_LIST)
    )
    report["credit_limit"] = credit_limit
    return PreparedNotice(
        source, documents, parsed, sources, prep, bundles, index, track_lines, credit_limit, report
    )


def _run(
    source: NoticeSource, deps: PipelineDeps, *, batch_report: dict[str, Any] | None = None
) -> NoticeRunResult:
    prepared = prepare_notice(source, deps, batch_report=batch_report)
    if isinstance(prepared, NoticeRunResult):
        return prepared
    source, documents, parsed = prepared.source, prepared.documents, prepared.parsed
    sources, prep, bundles = prepared.sources, prepared.prep, prepared.bundles
    index, track_lines, report = prepared.index, prepared.track_lines, prepared.report
    credit_limit = prepared.credit_limit
    version_id = source.notice_version_id
    validate = create_bundle_validator(sources)
    validate_data = create_data_validator(sources)
    validate_docs = create_doc_validator(sources)
    if deps.dry_run:
        report["tracks"] = track_lines
        report["bundles"] = [_describe_dry_bundle(b) for b in bundles]
        return NoticeRunResult(RunStatus.DRY_RUN, report=report)

    validations: list[BundleValidation] = []
    data_results: list[DataExtraction] = []
    doc_results: list[DocExtraction] = []
    selections: list[tuple[SelectionMethod, str]] = []
    jeonse: ConvertedJeonse | None = None
    lease: ConvertedLease | None = None
    track_labels: dict[str, str] = {}
    track_hints: dict[str, str] = {}  # 규칙 id → 묶음 제목 경로(P6b 경로 맞추기 보조)
    spent = 0
    # 서류 호출이 이 공고의 배점 항목을 보도록 규칙 묶음을 먼저 돌린다(398)
    for bundle in sorted(bundles, key=lambda b: b.bundle_id.startswith(DOC_BUNDLE_PREFIX)):
        if not bundle.is_extract_target:
            continue
        if spent >= credit_limit:
            raise CreditLimitExceededError(
                f"{spent}/{credit_limit} (다음 묶음 {bundle.bundle_id})", spent
            )
        if bundle.bundle_id == SELECTION_BUNDLE_ID:
            chosen = extract_selection_methods(
                bundle,
                llm=deps.llm,
                model=deps.model,
                track_lines=track_lines,
                max_attempts=deps.max_attempts,
            )
            spent += chosen.est_credits
            selections += [
                (method, chosen.track_labels.get(method.selection_method_id, ""))
                for method in chosen.selection_methods
            ]
            report["bundles"].append(_describe_selection_bundle(chosen))
            _save_llm_record(deps.store, source, bundle, chosen)
            continue
        if bundle.bundle_id.startswith(DOC_BUNDLE_PREFIX):
            docs = extract_documents(
                bundle,
                llm=deps.llm,
                model=deps.model,
                notice_version_id=version_id,
                validate=validate_docs,
                track_lines=track_lines,
                points_lines=list_points_lines([r for v in validations for r in v.rules]),
                rank_lines=list_rank_lines([r for v in validations for r in v.rules]),
                max_attempts=deps.max_attempts,
            )
            spent += docs.est_credits
            doc_results.append(docs)
            report["bundles"].append(_describe_doc_bundle(docs))
            _save_llm_record(deps.store, source, bundle, docs)
            continue
        if bundle.bundle_id == JEONSE_BUNDLE_ID:
            docs = extract_jeonse_criteria(
                bundle,
                llm=deps.llm,
                model=deps.model,
                notice_version_id=version_id,
                max_attempts=deps.max_attempts,
            )
            spent += docs.est_credits
            jeonse = docs.jeonse
            report["bundles"].append(_describe_doc_bundle(docs))
            _save_llm_record(deps.store, source, bundle, docs)
            continue
        if bundle.bundle_id == LEASE_BUNDLE_ID:
            docs = extract_lease_terms(
                bundle, llm=deps.llm, model=deps.model, max_attempts=deps.max_attempts
            )
            spent += docs.est_credits
            lease = docs.lease
            report["bundles"].append(_describe_doc_bundle(docs))
            _save_llm_record(deps.store, source, bundle, docs)
            continue
        if bundle.bundle_id == CONVERSION_BUNDLE_ID:
            docs = extract_conversion_rules(
                bundle,
                llm=deps.llm,
                model=deps.model,
                notice_version_id=version_id,
                validate=validate_docs,
                max_attempts=deps.max_attempts,
            )
            spent += docs.est_credits
            doc_results.append(docs)
            report["bundles"].append(_describe_doc_bundle(docs))
            _save_llm_record(deps.store, source, bundle, docs)
            continue
        if bundle.bundle_id in (DUPLICATE_BUNDLE_ID, ACTIONS_BUNDLE_ID):
            if bundle.bundle_id == DUPLICATE_BUNDLE_ID:
                docs = extract_duplicate_restrictions(
                    bundle,
                    llm=deps.llm,
                    model=deps.model,
                    notice_version_id=version_id,
                    max_attempts=deps.max_attempts,
                )
            else:
                docs = extract_notice_actions(
                    bundle,
                    llm=deps.llm,
                    model=deps.model,
                    notice_version_id=version_id,
                    track_lines=track_lines,
                    max_attempts=deps.max_attempts,
                )
            spent += docs.est_credits
            doc_results.append(docs)
            report["bundles"].append(_describe_doc_bundle(docs))
            _save_llm_record(deps.store, source, bundle, docs)
            continue
        if bundle.clause_kind == ClauseKind.DATA:
            data = extract_data_objects(
                bundle,
                llm=deps.llm,
                model=deps.model,
                notice_version_id=version_id,
                notice_date=prep.notice_date,
                validate=validate_data,
                track_lines=track_lines,
                max_attempts=deps.max_attempts,
            )
            spent += data.est_credits
            data_results.append(data)
            report["bundles"].append(_describe_data_bundle(data))
            _save_llm_record(deps.store, source, bundle, data)
            continue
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
        track_hints.update(dict.fromkeys(extraction.track_labels, " > ".join(bundle.section_path)))
        validation = validate_bundle_extraction(
            extraction, bundle, index, notice_version_id=version_id
        )
        validations.append(validation)
        # 검증이 만든 UNSUPPORTED 규칙(출력 없음·⑦)은 LLM 경로 표기가 없어 묶음 제목으로 맞춘다(494)
        track_hints.update(
            dict.fromkeys(validation.added_rule_ids, " > ".join(bundle.section_path))
        )
        report["bundles"].append(_describe_bundle(bundle.bundle_id, extraction, validation))
        _save_llm_record(deps.store, source, bundle, extraction)

    finished = validate_notice_extraction(
        validations,
        track_labels,
        prep,
        track_hints,
        clause_texts={clause_id: clause.text for clause_id, clause in index.clauses.items()},
        own_clause_ids={b.bundle_id: _list_own_clause_ids(b, index) for b in bundles},
    )
    notice_data = finish_notice_data(data_results, selections, prep)
    # 공급 배정을 못 뽑은 공고는 모집대상 표의 공급대상·모집 인원으로 채운다(684)
    table_allocations = build_table_allocations(
        sources, notice_data.recruit_units, prep.apply_tracks, notice_data.supply_allocations
    )
    notice_data.supply_allocations = table_allocations.supply_allocations
    notice_data.marks += table_allocations.marks
    # 같은 단지가 모집단위 둘 이상으로 갈라졌으면 배정이 있는 쪽으로 합친다(782)
    units = merge_split_recruit_units(
        notice_data.recruit_units, notice_data.supply_allocations, notice_data.rent_conditions
    )
    notice_data.recruit_units = units.recruit_units
    notice_data.supply_allocations = units.supply_allocations
    notice_data.rent_conditions = units.rent_conditions
    notice_data.marks += units.marks
    # 단지 「전체」 줄과 호별 줄을 다른 묶음에서 겹쳐 배정했으면 「전체」 줄을 뺀다(864)
    whole = drop_whole_unit_allocations(notice_data.supply_allocations, list_notice_totals(index))
    notice_data.supply_allocations = whole.supply_allocations
    notice_data.marks += whole.marks
    # 예비입주자 모집 배정의 건설호수·공가 호수를 예비 호수로 바꾼다(878)
    waitlist = align_waitlist_allocations(
        notice_data.supply_allocations, {cid: c.text for cid, c in index.clauses.items()}
    )
    notice_data.supply_allocations = waitlist.supply_allocations
    notice_data.marks += waitlist.marks
    # 주택형 칸 규칙의 상수를 공급 배정 이름으로 맞춘다(667)
    houses = align_house_types(finished.rules, notice_data.supply_allocations)
    finished.rules = houses.rules
    notice_data.marks += houses.marks
    # 조건부 칸 요건 갈래에 그 표시 조건을 묶는다(679)
    gated = align_gated_fields(finished.rules)
    finished.rules = gated.rules
    notice_data.marks += gated.marks
    unit_places = set_unit_locations(sources, notice_data.recruit_units)
    notice_data.recruit_units = unit_places.recruit_units
    notice_data.marks += unit_places.marks
    unit_values = set_unit_table_values(
        sources,
        notice_data.rent_conditions,
        prep.recruit_groups,
        notice_data.recruit_units,
        notice_data.supply_allocations,
    )
    notice_data.rent_conditions = unit_values.rent_conditions
    notice_data.marks += unit_values.marks
    prep.recruit_groups = unit_values.recruit_groups
    line_values = set_notice_line_values(sources, notice_data.rent_conditions, prep.recruit_groups)
    notice_data.rent_conditions = line_values.rent_conditions
    notice_data.marks += line_values.marks
    prep.recruit_groups = line_values.recruit_groups
    if jeonse is not None:
        jeonse_values = set_jeonse_criteria(
            jeonse, finished.apply_tracks, notice_data.rent_conditions
        )
        notice_data.rent_conditions = jeonse_values.rent_conditions
        notice_data.marks += jeonse_values.marks
        finished.lookup_tables += jeonse_values.lookup_tables
    if lease is not None:
        lease_values = set_lease_terms(lease, notice_data.rent_conditions)
        notice_data.rent_conditions = lease_values.rent_conditions
        notice_data.marks += lease_values.marks
    all_clauses = [clause for _, r in parsed for clause in r.clauses]
    house_build = build_houses(
        sources,
        notice_data.recruit_units,
        source.supply_frame,
        version_id,
        rule_revision=source.rule_revision,
    )
    # 「거주하는 모집권역」 조건을 주택 주소의 권역 시·도 규칙으로 바꾼다.
    # 서류가 규칙을 가리키기 전에 한다(870)
    clause_texts = {c.clause_id: c.text for c in all_clauses}
    regions = align_recruit_regions(finished.rules, house_build.houses, clause_texts)
    finished.rules = regions.rules
    notice_data.marks += regions.marks
    # 성년 요건의 계층 예외·미성년 세대주 예외 유형을 원문대로 맞춘다(872)
    adults = align_adult_exceptions(finished.rules, finished.apply_tracks, clause_texts)
    finished.rules = adults.rules
    notice_data.marks += adults.marks
    # 같은 배점이 다른 항목 코드로 두 벌 붙으면 코드를 하나로 맞춘다(873)
    dups = align_points_duplicates(finished.rules, finished.apply_tracks)
    finished.rules = dups.rules
    notice_data.marks += dups.marks
    # 소득 갈래·무주택 완화·결격 누락을 원문대로 맞춘다(874)
    eligibility = align_eligibility_rules(finished.rules, finished.apply_tracks, clause_texts)
    finished.rules = eligibility.rules
    notice_data.marks += eligibility.marks
    finish_notice_docs(
        doc_results,
        notice_data,
        rules=finished.rules,
        documents=[*documents, *source.extra_documents],
        clauses=all_clauses,
        prep=prep,
    )
    pattern = build_schedule_pattern(
        source.supply_frame,
        notice_data.schedule_items,
        notice_data.doc_requirements,
        [clause.text for clause in all_clauses],
    )
    notice_data.marks += pattern.marks
    clauses = relabel_clause_kinds(all_clauses, bundles)
    house_rents = list_house_rents(sources, house_build.houses, prep.notice_date)
    notice_data.rent_conditions += house_rents.rent_conditions
    result = _build_result(
        source,
        documents,
        clauses,
        prep,
        finished,
        notice_data,
        house_build,
        pattern.schedule_pattern,
    )
    report.update(
        house_list={
            "houses": len(house_build.houses),
            "unresolved": sum(
                h.validation_status == ValidationStatus.UNRESOLVED for h in house_build.houses
            ),
            "unmatched_clause_ids": house_build.unmatched_clause_ids,
            "not_unit_rows": house_build.not_unit_rows,
            "rent_conditions": len(house_rents.rent_conditions),
            "rent_unread_clause_ids": house_rents.unread_clause_ids,
        },
        est_credits=spent,
        processing_status=str(result.notice_version[0].processing_status),
        rule_count=len(result.rule),
        **({} if result.rule else {"failure": "NO_RULES: 규칙 0건이라 공개하지 않음"}),
        object_counts={
            name: len(getattr(result, name))
            for name in (
                "recruit_unit",
                "supply_allocation",
                "selection_method",
                "rent_condition",
                "schedule_item",
                "doc_requirement",
                "conversion_rule",
                "duplicate_restriction",
                "notice_action",
            )
        },
        notice_marks=[*finished.marks, *notice_data.marks],
        unmatched_track_rule_ids=finished.unmatched_track_rule_ids,
        track_conditions=finished.track_conditions,
    )
    return _finish(result, report, spent, deps)


def list_points_lines(rules: Sequence[Rule]) -> list[str]:
    """규칙의 배점 항목 → 서류 호출 입력 줄("코드: 원문 이름"). 같은 코드는 앞의 이름을 쓴다."""
    labels: dict[str, str] = {}
    for rule in rules:
        if rule.points_item:
            labels.setdefault(rule.points_item, rule.points_item_label or rule.points_item)
    return [f"{code}: {label}" for code, label in labels.items()]


def list_rank_lines(rules: Sequence[Rule]) -> list[str]:
    """순위 규칙의 topic → 서류 호출 입력 줄("코드: 원문 이름", 652). 같은 코드는 앞의 이름을 쓴다.

    규칙 호출이 `OTHER_*` topic을 공고마다 지어 쓰므로, 서류 호출이 같은 코드를 쓰게 넘긴다.
    """
    labels: dict[str, str] = {}
    for rule in rules:
        if rule.effect.kind == EffectKind.ASSIGN_RANK and rule.topic_code:
            labels.setdefault(rule.topic_code, rule.source_label)
    return [f"{code}: {label}" for code, label in labels.items()]


def _as_converted_pdf(document: Document, pdf: bytes) -> Document:
    """바꾼 PDF를 파싱할 때 넘기는 문서. id는 원본 문서 그대로라 조항이 원본 문서 행에 붙는다."""
    return document.model_copy(
        update={"file_format": FileFormat.PDF, "content_hash": hashlib.sha256(pdf).hexdigest()}
    )


def _save_raw(
    file: SourceFile, version_id: str, collected_at: datetime, store: ObjectStore
) -> Document:
    """원본 파일을 S3 `raw/{content_hash}.{확장자}`에 한 번만 두고 문서 행을 만든다."""
    content_hash = hashlib.sha256(file.content).hexdigest()
    key = build_raw_key(content_hash, RAW_EXTENSIONS[file.file_format])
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
    data: NoticeData,
    house_build: HouseBuild,
    schedule_pattern: SchedulePattern | None,
) -> ExtractionResult:
    unresolved = any(r.validation_status == ValidationStatus.UNRESOLVED for r in finished.rules)
    status = ProcessingStatus.PARTIALLY_UNRESOLVED if unresolved else ProcessingStatus.COMPLETE
    failure = None
    if not finished.rules:
        # 규칙이 하나도 없으면 전원 확인 필요가 되고, 제목을 잘못 읽은 경우가 대부분이다(408)
        status, failure = ProcessingStatus.FAILED, ProcessingFailureDetail.EXTRACT_FAILED
    has_doc_table = any(
        word in title for c in clauses for title in c.section_path for word in _DOC_TABLE_WORDS
    )
    version = _build_version(
        source,
        notice_date=prep.notice_date,
        certainty=prep.notice_date_certainty,
        status=status,
        failure=failure,
        doc_table=DocTableStatus.PRESENT if has_doc_table else DocTableStatus.ABSENT,
    ).model_copy(update={"schedule_pattern": schedule_pattern})
    return ExtractionResult(
        notice_version=[version],
        document=[*documents, *source.extra_documents],
        clause=_with_revision(clauses, source.rule_revision),
        apply_track=finished.apply_tracks,
        recruit_group=prep.recruit_groups,
        recruit_unit=data.recruit_units,
        house=house_build.houses,
        supply_allocation=data.supply_allocations,
        rule=finished.rules,
        selection_method=data.selection_methods,
        household_scope=finished.household_scopes,
        lookup_table=finished.lookup_tables,
        rent_condition=data.rent_conditions,
        conversion_rule=data.conversion_rules,
        doc_requirement=data.doc_requirements,
        schedule_item=data.schedule_items,
        notice_action=data.notice_actions,
        duplicate_restriction=data.duplicate_restrictions,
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
        collect_status=source.collect_status,
        processing_status=status,
        processing_failure_detail=failure,
        is_revision=source.version_no > 1 if source.is_revision is None else source.is_revision,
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
    """공고문을 조항으로 만들지 못했거나 경로가 무너졌다: 문서만 든 FAILED 차수(공개하지 않음)."""
    version = _build_version(
        source,
        notice_date=source.posted_on,
        certainty=NoticeDateCertainty.NEEDS_REVIEW,
        status=ProcessingStatus.FAILED,
        failure=failure,
        doc_table=DocTableStatus.EXTRACT_FAILED,
    )
    result = ExtractionResult(
        notice_version=[version], document=[*documents, *source.extra_documents]
    )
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
    bundle: Bundle,
    extraction: BundleExtraction | DataExtraction | DocExtraction,
) -> None:
    """묶음의 GMS 출력 원본을 처리 기록에 남긴다. 모양은 tests/fixtures/llm_outputs/와 같다.

    공개 공고문을 구조화한 결과라 개인정보가 없다. 다시 돌리지 않고 변환·검증을 재현하는 데 쓴다.
    `text_sha256`은 묶음 글의 해시다. 다시 재생할 때 묶음 글이 바뀌었는지 본다(-500).
    """
    calls = extraction.calls
    record = {
        "bundle_id": bundle.bundle_id,
        "section_path": bundle.section_path,
        "text_sha256": build_text_hash(bundle.text),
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
    key = f"runs/{source.notice_version_id}/{source.rule_revision}/llm/{bundle.bundle_id}.json"
    store.save_object(
        key, json.dumps(record, ensure_ascii=False, indent=2).encode("utf-8"), "application/json"
    )


def build_text_hash(text: str) -> str:
    """묶음 글 해시. 처리 기록과 지금 묶음이 같은 글인지 비교한다(-500)."""
    return hashlib.sha256(text.encode("utf-8")).hexdigest()


def _list_own_clause_ids(bundle: Bundle, index: ClauseIndex) -> frozenset[str]:
    """묶음 본문 조항과 그 하위 항목·표 행 id(참조 제외). 참조 순위 규칙 버리기에 쓴다(501)."""
    return frozenset(
        cid for top in bundle.clause_ids for cid in [top, *index.children.get(top, [])]
    )


def _describe_dry_bundle(bundle: Bundle) -> dict[str, Any]:
    """`dry_run` 묶음표 한 줄. 본문은 개발셋 문구 검사(499)가 읽는다."""
    return {
        "bundle_id": bundle.bundle_id,
        "clause_kind": str(bundle.clause_kind),
        "kind_basis": bundle.kind_basis,
        "section_path": bundle.section_path,
        "pages": bundle.page_indexes,
        "clauses": len(bundle.clause_ids),
        "attachments": len(bundle.attachments),
        "unresolved_refs": len(bundle.unresolved_refs),
        "chars": bundle.chars,
        "skip_reason": bundle.skip_reason,
        "text": bundle.text,
    }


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
        "calls": _describe_calls(extraction),
    }


def _describe_selection_bundle(chosen: BundleExtraction) -> dict[str, Any]:
    return {
        "bundle_id": chosen.bundle_id,
        "kind": "SELECTION",
        "selection_methods": len(chosen.selection_methods),
        "attempts": len(chosen.calls),
        "output_missing": chosen.is_output_missing,
        "failures": [f.describe() for f in chosen.failures],
        "retry_error": chosen.retry_error,
        "calls": _describe_calls(chosen),
    }


def _describe_data_bundle(data: DataExtraction) -> dict[str, Any]:
    return {
        "bundle_id": data.bundle_id,
        "kind": "DATA",
        "recruit_units": len(data.recruit_units),
        "supply_allocations": len(data.supply_allocations),
        "rent_conditions": len(data.rent_conditions),
        "schedule_items": len(data.schedule_items),
        "attempts": len(data.calls),
        "output_missing": data.is_output_missing,
        # 남은 실패가 걸린 객체는 버렸다(validation_status 칸이 없다)
        "failures": [f.describe() for f in data.failures],
        "unextracted": data.unextracted,
        "retry_error": data.retry_error,
        "calls": _describe_calls(data),
    }


def _describe_doc_bundle(docs: DocExtraction) -> dict[str, Any]:
    return {
        "bundle_id": docs.bundle_id,
        "kind": "DOC",
        "doc_requirements": len(docs.doc_requirements),
        "conversion_rules": len(docs.conversion_rules),
        "duplicate_restrictions": len(docs.duplicate_restrictions),
        "notice_actions": len(docs.notice_actions),
        "attempts": len(docs.calls),
        "output_missing": docs.is_output_missing,
        "failures": [f.describe() for f in docs.failures],
        "retry_error": docs.retry_error,
        "calls": _describe_calls(docs),
    }


def _describe_calls(
    extraction: BundleExtraction | DataExtraction | DocExtraction,
) -> list[dict[str, Any]]:
    return [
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
    ]

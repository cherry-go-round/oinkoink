"""묶음 1개 → Sonnet 구조화 출력 → 스키마 객체 → (실패 시) 그 묶음만 1회 재추출(P5, P6 재추출 경로).

- 호출: GMS Claude(`gms_extract_model`, effort medium), `messages.parse`.
  조건 묶음은 `extract_rules`(`LLMExtraction`), 데이터 묶음은
  `extract_data_objects`(`LLMDataExtraction`, 230)다. 서류 절은 `extract_documents`, 전환 기준·
  중복 제한·공고 행동은 `extract_conversion_rules`·`extract_duplicate_restrictions`·
  `extract_notice_actions`(286)다. 재시도·재추출·기록은 모두 같다.
- 추출 호출은 SDK 재시도를 끈다(`create_extract_client`). GMS가 늦게 답할 때 SDK가 다시
  보내면 앞 요청도 과금됐다(PoC 154). 그래서 일시 오류 재시도는 여기서 한다(229):
  429·5xx·연결 오류만 `max_attempts`번까지(지수 대기). 타임아웃은 GMS가 이미 처리 중일 수 있어
  다시 보내지 않는다. 남은 오류는 `ExternalServiceError(retryable=True)`로 올리고, 그 공고를
  다음 배치로 미룰지는 worker가 정한다.
- 검증 실패 때의 재추출은 1회다. 재추출 호출이 오류로 끝나면 이미 과금된 1차 결과를 버리지 않고
  그것으로 마친다(`retry_error`에 이유).
- 거절(refusal)·출력 길이 초과(max_tokens)·출력 형식 불통과는 묶음 전체의 SCHEMA_INVALID로
  보고 재추출한다.
- `validate`: 변환된 결과를 받아 실패 목록을 돌려주는 함수. 검증(227
  `validate.create_bundle_validator`)을 worker가 넘긴다. extract/는 validate/를 import하지 않는다.
"""

import json
import logging
import time
from collections.abc import Callable, Sequence
from dataclasses import dataclass, field, replace
from datetime import date
from typing import Any

import anthropic
from pydantic import ValidationError
from tenacity import (
    RetryCallState,
    Retrying,
    retry_if_exception,
    stop_after_attempt,
    wait_exponential,
)

from oinkoink_ai.core.config import Settings
from oinkoink_ai.core.errors import ExternalServiceError
from oinkoink_ai.core.llm import create_llm_client
from oinkoink_ai.extract.bundles import Bundle
from oinkoink_ai.extract.convert import (
    BUNDLE_TARGET,
    ConvertedBundle,
    ObjectFailure,
    apply_validation_statuses,
    convert_extraction,
    convert_selection_extraction,
)
from oinkoink_ai.extract.convert_data import ConvertedData, convert_data_extraction
from oinkoink_ai.extract.convert_docs import (
    ConvertedDocs,
    convert_conversion_extraction,
    convert_doc_extraction,
    convert_duplicate_extraction,
    convert_notice_action_extraction,
)
from oinkoink_ai.extract.jeonse import ConvertedJeonse, convert_jeonse_extraction
from oinkoink_ai.extract.lease import ConvertedLease, convert_lease_extraction
from oinkoink_ai.extract.llm_models import (
    LLMConversionExtraction,
    LLMDataExtraction,
    LLMDocExtraction,
    LLMDuplicateExtraction,
    LLMExtraction,
    LLMJeonseExtraction,
    LLMLeaseExtraction,
    LLMNoticeActionExtraction,
    LLMSelectionExtraction,
)
from oinkoink_ai.extract.prompts import (
    PROMPT_VERSION,
    build_bundle_message,
    build_conversion_system_prompt,
    build_data_message,
    build_data_system_prompt,
    build_doc_message,
    build_doc_system_prompt,
    build_duplicate_system_prompt,
    build_jeonse_system_prompt,
    build_lease_system_prompt,
    build_notice_action_system_prompt,
    build_retry_message,
    build_selection_system_prompt,
    build_system_prompt,
)
from oinkoink_ai.schema.codes import FailureReason, ValidationStatus
from oinkoink_ai.schema.models import (
    ConversionRule,
    DocRequirement,
    DuplicateRestriction,
    HouseholdScope,
    LookupTable,
    NoticeAction,
    RecruitUnit,
    RentCondition,
    Rule,
    ScheduleItem,
    SelectionMethod,
    SupplyAllocation,
)

logger = logging.getLogger(__name__)

# 출생자녀 가산처럼 칸이 많은 값참조표를 내는 묶음이 16,000에서 잘렸다(-401, SH B21·B23).
# 잘린 JSON은 형식 검사에서 떨어지고 사용량이 남지 않는다
MAX_TOKENS = 32000
EFFORT = "medium"
# 크레딧(1k 토큰당 입력, 출력). 1크레딧 = $0.0001이고 GMS 크레딧은 Claude API 정가와 같다(호출별
# 대조, 콘솔: Haiku 5.5 1천 토큰당 1.0·5.0, 515). 실제 청구와 다를 수 있어 기록용이다
_CREDITS_PER_KTOK = {
    "claude-sonnet-5-5": (20, 100),
    "claude-opus-5-5": (40, 200),
    "claude-haiku-5-5": (1.0, 5.0),
    # 추출 모델 비교(546)용. GMS 표에서 GPT 5.6 Sol은 Sonnet 5.5와 같은 값, Gemini 2.5 Pro는 그 3/4
    "gpt-5.6-sol": (20, 100),
    "gemini-2.5-pro": (15, 75),
}
# 프롬프트 캐시(515): 1시간 캐시 쓰기는 입력 단가의 2배, 읽기는 0.1배. Message Batches는 전부 0.5배.
# GMS는 캐시 토큰도 입력 단가 그대로 센다(콘솔). GMS 호출에는 캐시 표시를 붙이지 않아 0이다
CACHE_WRITE_RATE = 2.0
CACHE_READ_RATE = 0.1
BATCH_RATE = 0.5


def estimate_credits(
    model: str,
    input_tokens: int,
    output_tokens: int,
    *,
    cache_write_tokens: int = 0,
    cache_read_tokens: int = 0,
    batch: bool = False,
) -> int:
    """추정 크레딧. 캐시 쓰기·읽기는 직접 호출(515)의 정가 배율로 센다."""
    per_input, per_output = _CREDITS_PER_KTOK.get(model, (0, 0))
    weighted_input = (
        input_tokens + cache_write_tokens * CACHE_WRITE_RATE + cache_read_tokens * CACHE_READ_RATE
    )
    credits = (weighted_input * per_input + output_tokens * per_output) / 1000
    return round(credits * (BATCH_RATE if batch else 1.0))


type Validator = Callable[[ConvertedBundle, Bundle], list[ObjectFailure]]
type DataValidator = Callable[[ConvertedData, Bundle], list[ObjectFailure]]
type DocValidator = Callable[[ConvertedDocs, Bundle], list[ObjectFailure]]


@dataclass(frozen=True)
class LLMCallRecord:
    """호출 1회 기록(비용 추적, 154). S3 runs/에 쓰는 것은 228·229."""

    attempt: int
    model: str
    prompt_version: str
    stop_reason: str | None
    input_tokens: int
    output_tokens: int
    seconds: float
    est_credits: int
    request_id: str | None
    # 변환된 규칙 수(데이터 묶음은 객체 수, 출력이 없으면 None). 재추출 뒤 급감 검사(P6 ⑩)
    rule_count: int | None = None
    # 구조화 출력 원본(LLM 출력 JSON). 처리 기록 runs/와 fixture(llm_outputs/)에 남긴다(229)
    output: dict[str, Any] | None = None
    # 프롬프트 캐시 토큰(515). 직접 호출만 0이 아니다
    cache_creation_input_tokens: int = 0
    cache_read_input_tokens: int = 0


@dataclass
class BundleExtraction:
    bundle_id: str
    rules: list[Rule] = field(default_factory=list)
    lookup_tables: list[LookupTable] = field(default_factory=list)
    household_scopes: list[HouseholdScope] = field(default_factory=list)
    unextracted: list[str] = field(default_factory=list)
    failures: list[ObjectFailure] = field(default_factory=list)  # 마지막으로 쓴 시도에 남은 실패
    calls: list[LLMCallRecord] = field(default_factory=list)
    is_output_missing: bool = False  # 재추출까지 출력을 얻지 못함. 검증(227)이 UNSUPPORTED 규칙으로
    keys: dict[str, str] = field(default_factory=dict)  # 스키마 id → LLM 임시 키(마지막 시도)
    track_labels: dict[str, str] = field(default_factory=dict)  # 규칙·선정방식 id → 경로 표기
    retry_error: str | None = None  # 재추출 호출이 오류로 끝나 1차 결과를 썼으면 그 이유
    # 경로 id는 PENDING_TRACK_ID. P6b가 경로를 맞추고 경로마다 합친다(230)
    selection_methods: list[SelectionMethod] = field(default_factory=list)

    @property
    def est_credits(self) -> int:
        return sum(call.est_credits for call in self.calls)


@dataclass
class DataExtraction:
    """데이터 묶음 1개의 추출 결과(230). 경로·모집단위 id는 P6b가 확정한다."""

    bundle_id: str
    recruit_units: list[RecruitUnit] = field(default_factory=list)
    supply_allocations: list[SupplyAllocation] = field(default_factory=list)
    rent_conditions: list[RentCondition] = field(default_factory=list)
    schedule_items: list[ScheduleItem] = field(default_factory=list)
    unextracted: list[str] = field(default_factory=list)
    failures: list[ObjectFailure] = field(default_factory=list)  # 마지막으로 쓴 시도에 남은 실패
    calls: list[LLMCallRecord] = field(default_factory=list)
    is_output_missing: bool = False
    keys: dict[str, str] = field(default_factory=dict)
    track_labels: dict[str, str] = field(default_factory=dict)  # 객체 id → 경로 표기
    retry_error: str | None = None

    @property
    def est_credits(self) -> int:
        return sum(call.est_credits for call in self.calls)


@dataclass
class DocExtraction:
    """서류 절·전환 기준·중복 제한·공고 행동 묶음 1개의 추출 결과(286). 연결은 P6b가 한다."""

    bundle_id: str
    doc_requirements: list[DocRequirement] = field(default_factory=list)
    conversion_rules: list[ConversionRule] = field(default_factory=list)
    duplicate_restrictions: list[DuplicateRestriction] = field(default_factory=list)
    notice_actions: list[NoticeAction] = field(default_factory=list)
    failures: list[ObjectFailure] = field(default_factory=list)  # 마지막으로 쓴 시도에 남은 실패
    calls: list[LLMCallRecord] = field(default_factory=list)
    is_output_missing: bool = False
    track_labels: dict[str, str] = field(default_factory=dict)  # 서류·행동 id → 경로 표기
    supports_topics: dict[str, list[str]] = field(default_factory=dict)  # 서류 id → topic_code
    form_labels: dict[str, str] = field(default_factory=dict)  # 서류 id → 양식 원문 표기
    unit_refs: dict[str, str] = field(default_factory=dict)  # 전환 id → 모집단위 이름
    jeonse: ConvertedJeonse | None = None  # 물색형 금액 기준(395)
    lease: ConvertedLease | None = None  # 공고 단위 임대기간(497)
    retry_error: str | None = None

    @property
    def est_credits(self) -> int:
        return sum(call.est_credits for call in self.calls)


def create_extract_client(settings: Settings) -> anthropic.Anthropic:
    """추출용 GMS 클라이언트. SDK 재시도를 끈다(중복 과금 방지)."""
    return create_llm_client(settings).with_options(max_retries=0)


def extract_rules(
    bundle: Bundle,
    *,
    llm: anthropic.Anthropic,
    model: str,
    notice_version_id: str,
    validate: Validator | None = None,
    track_lines: Sequence[str] = (),
    max_attempts: int = 3,
    wait_multiplier: float = 5.0,
) -> BundleExtraction:
    """조건 묶음 1개에서 규칙·값참조표·세대범위를 뽑는다. 실패하면 이유를 붙여 1회만 다시 뽑는다.

    `track_lines`: P2c 경로 목록("경로 키: 원문 표기"). 입력 끝에 붙여 경로 키로 쓰게 한다.
    1차 호출이 재시도 뒤에도 오류면 `ExternalServiceError`를 올린다(그 묶음은 결과가 없다).
    """
    call_llm = _Caller(
        llm, model, build_system_prompt(), max_attempts, wait_multiplier, LLMExtraction
    )

    def convert(output: LLMExtraction) -> tuple[ConvertedBundle, list[ObjectFailure], int]:
        converted = convert_extraction(output, bundle, notice_version_id=notice_version_id)
        failures = list(converted.failures)
        if validate is not None:
            failures += validate(converted, bundle)
        return converted, failures, len(converted.rules)

    content = build_bundle_message(bundle.text, track_lines)
    attempts, final, retry_error = _extract_with_retry(bundle, content, call_llm, convert)
    result = BundleExtraction(
        bundle_id=bundle.bundle_id,
        failures=final.failures,
        calls=[attempt.call for attempt in attempts],
        retry_error=retry_error,
    )
    if final.converted is None:
        result.is_output_missing = True
    else:
        converted = apply_validation_statuses(final.converted, final.failures, bundle)
        result.rules = converted.rules
        result.lookup_tables = converted.lookup_tables
        result.household_scopes = converted.household_scopes
        result.unextracted = converted.unextracted
        result.keys = converted.keys
        result.track_labels = converted.track_labels
    logger.info(
        "extract %s: 규칙 %d 값참조표 %d 세대범위 %d 실패 %d 호출 %d 추정 %d크레딧",
        bundle.bundle_id,
        len(result.rules),
        len(result.lookup_tables),
        len(result.household_scopes),
        len(result.failures),
        len(result.calls),
        result.est_credits,
    )
    return result


def extract_data_objects(
    bundle: Bundle,
    *,
    llm: anthropic.Anthropic,
    model: str,
    notice_version_id: str,
    notice_date: date,
    validate: DataValidator | None = None,
    track_lines: Sequence[str] = (),
    max_attempts: int = 3,
    wait_multiplier: float = 5.0,
) -> DataExtraction:
    """데이터 묶음 1개에서 모집단위·공급 배정·임대조건·일정을 뽑는다(230). 재추출은 1회다.

    검증 뒤에도 실패가 남은 객체는 버린다(이 객체들에는 validation_status 칸이 없다).
    버린 이유는 `failures`로 처리 기록에 남는다. 버린 모집단위를 가리키는 공급 배정·임대조건도
    버린다.
    """
    call_llm = _Caller(
        llm, model, build_data_system_prompt(), max_attempts, wait_multiplier, LLMDataExtraction
    )

    def convert(output: LLMDataExtraction) -> tuple[ConvertedData, list[ObjectFailure], int]:
        converted = convert_data_extraction(
            output, bundle, notice_version_id=notice_version_id, notice_date=notice_date
        )
        failures = list(converted.failures)
        if validate is not None:
            failures += validate(converted, bundle)
        return converted, failures, converted.object_count

    content = build_data_message(bundle.text, track_lines, notice_date)
    attempts, final, retry_error = _extract_with_retry(bundle, content, call_llm, convert)
    result = DataExtraction(
        bundle_id=bundle.bundle_id,
        failures=final.failures,
        calls=[attempt.call for attempt in attempts],
        retry_error=retry_error,
    )
    if final.converted is None:
        result.is_output_missing = True
    else:
        _keep_passed_data(result, final.converted, final.failures)
    logger.info(
        "extract data %s: 모집단위 %d 공급 %d 임대조건 %d 일정 %d 실패 %d 호출 %d 추정 %d크레딧",
        bundle.bundle_id,
        len(result.recruit_units),
        len(result.supply_allocations),
        len(result.rent_conditions),
        len(result.schedule_items),
        len(result.failures),
        len(result.calls),
        result.est_credits,
    )
    return result


def extract_selection_methods(
    bundle: Bundle,
    *,
    llm: anthropic.Anthropic,
    model: str,
    track_lines: Sequence[str] = (),
    max_attempts: int = 3,
    wait_multiplier: float = 5.0,
) -> BundleExtraction:
    """선정방식 묶음(`bundles.SELECTION_BUNDLE_ID`, 공고당 1개)에서 경로별 선정방식을 뽑는다(230).

    결과는 `selection_methods`(경로 id는 PENDING_TRACK_ID)와 `track_labels`뿐이다. 코드값·칸 이름이
    틀리면 1회 재추출한다.
    """
    call_llm = _Caller(
        llm,
        model,
        build_selection_system_prompt(),
        max_attempts,
        wait_multiplier,
        LLMSelectionExtraction,
    )

    def convert(output: LLMSelectionExtraction) -> tuple[ConvertedBundle, list[ObjectFailure], int]:
        converted = convert_selection_extraction(output, bundle)
        return converted, list(converted.failures), len(converted.selection_methods)

    content = build_bundle_message(bundle.text, track_lines)
    attempts, final, retry_error = _extract_with_retry(bundle, content, call_llm, convert)
    result = BundleExtraction(
        bundle_id=bundle.bundle_id,
        failures=final.failures,
        calls=[attempt.call for attempt in attempts],
        retry_error=retry_error,
        is_output_missing=final.converted is None,
    )
    if final.converted is not None:
        result.selection_methods = final.converted.selection_methods
        result.track_labels = final.converted.track_labels
    logger.info(
        "extract selection %s: 선정방식 %d 실패 %d 호출 %d 추정 %d크레딧",
        bundle.bundle_id,
        len(result.selection_methods),
        len(result.failures),
        len(result.calls),
        result.est_credits,
    )
    return result


def extract_documents(
    bundle: Bundle,
    *,
    llm: anthropic.Anthropic,
    model: str,
    notice_version_id: str,
    validate: DocValidator | None = None,
    track_lines: Sequence[str] = (),
    points_lines: Sequence[str] = (),
    rank_lines: Sequence[str] = (),
    max_attempts: int = 3,
    wait_multiplier: float = 5.0,
) -> DocExtraction:
    """서류 절 1개에서 서류요건을 뽑는다(286). 재추출은 1회다.

    `points_lines`: 이 공고 규칙의 배점 항목("코드: 원문 이름"). 입력 끝에 붙인다(398).
    `rank_lines`: 이 공고 순위 규칙의 topic("코드: 원문 이름"). 입력 끝에 붙인다(652).

    재추출 뒤에도 실패가 남은 서류는 버리지 않고 UNRESOLVED로 둔다. 서류가 목록에서 빠지면
    신청자가 놓치므로, 문제가 있다는 표시를 달고 남긴다.
    """
    call_llm = _Caller(
        llm, model, build_doc_system_prompt(), max_attempts, wait_multiplier, LLMDocExtraction
    )

    def convert(output: LLMDocExtraction) -> tuple[ConvertedDocs, list[ObjectFailure], int]:
        converted = convert_doc_extraction(output, bundle, notice_version_id=notice_version_id)
        failures = list(converted.failures)
        if validate is not None:
            failures += validate(converted, bundle)
        return converted, failures, len(converted.doc_requirements)

    content = build_doc_message(bundle.text, track_lines, points_lines, rank_lines)
    attempts, final, retry_error = _extract_with_retry(bundle, content, call_llm, convert)
    result = DocExtraction(
        bundle_id=bundle.bundle_id,
        failures=final.failures,
        calls=[attempt.call for attempt in attempts],
        retry_error=retry_error,
        is_output_missing=final.converted is None,
    )
    if final.converted is not None:
        failed = {failure.target_key for failure in final.failures}
        result.doc_requirements = [
            doc.model_copy(update={"validation_status": ValidationStatus.UNRESOLVED})
            if doc.doc_requirement_id in failed
            else doc
            for doc in final.converted.doc_requirements
        ]
        result.track_labels = final.converted.track_labels
        result.supports_topics = final.converted.supports_topics
        result.form_labels = final.converted.form_labels
    logger.info(
        "extract docs %s: 서류 %d 실패 %d 호출 %d 추정 %d크레딧",
        bundle.bundle_id,
        len(result.doc_requirements),
        len(result.failures),
        len(result.calls),
        result.est_credits,
    )
    return result


def extract_conversion_rules(
    bundle: Bundle,
    *,
    llm: anthropic.Anthropic,
    model: str,
    notice_version_id: str,
    validate: DocValidator | None = None,
    max_attempts: int = 3,
    wait_multiplier: float = 5.0,
) -> DocExtraction:
    """전환 기준 묶음(공고당 1개)에서 전환 기준을 뽑는다(286). 재추출은 1회다.

    재추출 뒤에도 실패가 남은 기준은 버린다(validation_status 칸이 없고, 틀린 이율로 계산되면
    안 된다).
    """
    call_llm = _Caller(
        llm,
        model,
        build_conversion_system_prompt(),
        max_attempts,
        wait_multiplier,
        LLMConversionExtraction,
    )

    def convert(output: LLMConversionExtraction) -> tuple[ConvertedDocs, list[ObjectFailure], int]:
        converted = convert_conversion_extraction(
            output, bundle, notice_version_id=notice_version_id
        )
        failures = list(converted.failures)
        if validate is not None:
            failures += validate(converted, bundle)
        return converted, failures, len(converted.conversion_rules)

    attempts, final, retry_error = _extract_with_retry(bundle, bundle.text, call_llm, convert)
    result = DocExtraction(
        bundle_id=bundle.bundle_id,
        failures=final.failures,
        calls=[attempt.call for attempt in attempts],
        retry_error=retry_error,
        is_output_missing=final.converted is None,
    )
    if final.converted is not None:
        failed = {failure.target_key for failure in final.failures}
        result.conversion_rules = [
            rule
            for rule in final.converted.conversion_rules
            if rule.conversion_rule_id not in failed
        ]
        result.unit_refs = final.converted.unit_refs
    logger.info(
        "extract conversion: 전환 기준 %d 실패 %d 호출 %d 추정 %d크레딧",
        len(result.conversion_rules),
        len(result.failures),
        len(result.calls),
        result.est_credits,
    )
    return result


def extract_lease_terms(
    bundle: Bundle,
    *,
    llm: anthropic.Anthropic,
    model: str,
    max_attempts: int = 3,
    wait_multiplier: float = 5.0,
) -> DocExtraction:
    """임대기간 묶음(공고당 1개)에서 공고 단위 lease_term을 뽑는다(497). 재추출은 1회다.

    재추출 뒤에도 실패하면 버린다. 빈 임대조건 행에만 넣으므로 틀린 값을 넣는 것보다 비워 둔다.
    """
    call_llm = _Caller(
        llm, model, build_lease_system_prompt(), max_attempts, wait_multiplier, LLMLeaseExtraction
    )

    def convert(output: LLMLeaseExtraction) -> tuple[ConvertedLease, list[ObjectFailure], int]:
        converted = convert_lease_extraction(output, bundle)
        return converted, list(converted.failures), int(converted.lease_term is not None)

    attempts, final, retry_error = _extract_with_retry(bundle, bundle.text, call_llm, convert)
    result = DocExtraction(
        bundle_id=bundle.bundle_id,
        failures=final.failures,
        calls=[attempt.call for attempt in attempts],
        retry_error=retry_error,
        is_output_missing=final.converted is None,
    )
    if final.converted is not None and not final.failures:
        result.lease = final.converted
    logger.info(
        "extract lease: 임대기간 %d 실패 %d 호출 %d 추정 %d크레딧",
        int(result.lease is not None and result.lease.lease_term is not None),
        len(result.failures),
        len(result.calls),
        result.est_credits,
    )
    return result


def extract_jeonse_criteria(
    bundle: Bundle,
    *,
    llm: anthropic.Anthropic,
    model: str,
    notice_version_id: str,
    max_attempts: int = 3,
    wait_multiplier: float = 5.0,
) -> DocExtraction:
    """물색형 금액 기준 묶음(공고당 1개)에서 기준표·끝수 처리를 뽑는다(395). 재추출은 1회다.

    재추출 뒤에도 실패한 표는 버린다. 틀린 기준으로 금액을 계산하면 안 된다.
    """
    call_llm = _Caller(
        llm,
        model,
        build_jeonse_system_prompt(),
        max_attempts,
        wait_multiplier,
        LLMJeonseExtraction,
    )

    def convert(output: LLMJeonseExtraction) -> tuple[ConvertedJeonse, list[ObjectFailure], int]:
        converted = convert_jeonse_extraction(output, bundle, notice_version_id=notice_version_id)
        return converted, list(converted.failures), len(converted.tables)

    attempts, final, retry_error = _extract_with_retry(bundle, bundle.text, call_llm, convert)
    result = DocExtraction(
        bundle_id=bundle.bundle_id,
        failures=final.failures,
        calls=[attempt.call for attempt in attempts],
        retry_error=retry_error,
        is_output_missing=final.converted is None,
    )
    if final.converted is not None:
        failed = {failure.target_key for failure in final.failures}
        converted = final.converted
        converted.tables = [t for t in converted.tables if t.lookup_table_id not in failed]
        if converted.preferential and converted.preferential.lookup_table_id in failed:
            converted.preferential = None
        result.jeonse = converted
    logger.info(
        "extract jeonse: 기준표 %d 실패 %d 호출 %d 추정 %d크레딧",
        len(result.jeonse.tables) if result.jeonse else 0,
        len(result.failures),
        len(result.calls),
        result.est_credits,
    )
    return result


def extract_duplicate_restrictions(
    bundle: Bundle,
    *,
    llm: anthropic.Anthropic,
    model: str,
    notice_version_id: str,
    max_attempts: int = 3,
    wait_multiplier: float = 5.0,
) -> DocExtraction:
    """중복 제한 묶음(공고당 1개)에서 제한을 뽑는다(286). 코드값이 틀리면 1회 재추출한다.

    재추출 뒤에도 근거가 틀린 제한은 UNRESOLVED로 남긴다(행을 지우면 안내가 사라진다).
    """
    call_llm = _Caller(
        llm,
        model,
        build_duplicate_system_prompt(),
        max_attempts,
        wait_multiplier,
        LLMDuplicateExtraction,
    )

    def convert(output: LLMDuplicateExtraction) -> tuple[ConvertedDocs, list[ObjectFailure], int]:
        converted = convert_duplicate_extraction(
            output, bundle, notice_version_id=notice_version_id
        )
        return converted, list(converted.failures), len(converted.duplicate_restrictions)

    attempts, final, retry_error = _extract_with_retry(bundle, bundle.text, call_llm, convert)
    result = DocExtraction(
        bundle_id=bundle.bundle_id,
        failures=final.failures,
        calls=[attempt.call for attempt in attempts],
        retry_error=retry_error,
        is_output_missing=final.converted is None,
    )
    if final.converted is not None:
        result.duplicate_restrictions = [
            _mark_unresolved(item, item.duplicate_restriction_id, final.failures)
            for item in final.converted.duplicate_restrictions
        ]
    logger.info(
        "extract duplicate: 중복 제한 %d 실패 %d 호출 %d 추정 %d크레딧",
        len(result.duplicate_restrictions),
        len(result.failures),
        len(result.calls),
        result.est_credits,
    )
    return result


def extract_notice_actions(
    bundle: Bundle,
    *,
    llm: anthropic.Anthropic,
    model: str,
    notice_version_id: str,
    track_lines: Sequence[str] = (),
    max_attempts: int = 3,
    wait_multiplier: float = 5.0,
) -> DocExtraction:
    """공고 행동 묶음(공고당 1개)에서 단계별 행동을 뽑는다(286). 재추출은 1회다.

    재추출 뒤에도 근거가 틀린 행동은 UNRESOLVED로 남긴다(스키마 결정 59).
    """
    call_llm = _Caller(
        llm,
        model,
        build_notice_action_system_prompt(),
        max_attempts,
        wait_multiplier,
        LLMNoticeActionExtraction,
    )

    def convert(
        output: LLMNoticeActionExtraction,
    ) -> tuple[ConvertedDocs, list[ObjectFailure], int]:
        converted = convert_notice_action_extraction(
            output, bundle, notice_version_id=notice_version_id
        )
        return converted, list(converted.failures), len(converted.notice_actions)

    content = build_bundle_message(bundle.text, track_lines)
    attempts, final, retry_error = _extract_with_retry(bundle, content, call_llm, convert)
    result = DocExtraction(
        bundle_id=bundle.bundle_id,
        failures=final.failures,
        calls=[attempt.call for attempt in attempts],
        retry_error=retry_error,
        is_output_missing=final.converted is None,
    )
    if final.converted is not None:
        result.notice_actions = [
            _mark_unresolved(item, item.notice_action_id, final.failures)
            for item in final.converted.notice_actions
        ]
        result.track_labels = final.converted.track_labels
    logger.info(
        "extract actions: 공고 행동 %d 실패 %d 호출 %d 추정 %d크레딧",
        len(result.notice_actions),
        len(result.failures),
        len(result.calls),
        result.est_credits,
    )
    return result


def _mark_unresolved[T: (DuplicateRestriction, NoticeAction)](
    item: T, object_id: str, failures: list[ObjectFailure]
) -> T:
    reasons = [f.reason for f in failures if f.target_key == object_id]
    if not reasons:
        return item
    update = {"validation_status": ValidationStatus.UNRESOLVED, "failure_reasons": reasons}
    return item.model_copy(update=update)


def _keep_passed_data(
    result: DataExtraction, converted: ConvertedData, failures: list[ObjectFailure]
) -> None:
    failed_keys = {failure.target_key for failure in failures}
    kept = {object_id for object_id, key in converted.keys.items() if key not in failed_keys}
    result.recruit_units = [u for u in converted.recruit_units if u.recruit_unit_id in kept]
    units = {None, *(u.recruit_unit_id for u in result.recruit_units)}
    result.supply_allocations = [
        a
        for a in converted.supply_allocations
        if a.supply_allocation_id in kept and a.recruit_unit_id in units
    ]
    result.rent_conditions = [
        r
        for r in converted.rent_conditions
        if r.rent_condition_id in kept and r.recruit_unit_id in units
    ]
    result.schedule_items = [s for s in converted.schedule_items if s.schedule_item_id in kept]
    result.unextracted = converted.unextracted
    result.keys = converted.keys
    result.track_labels = converted.track_labels


@dataclass
class _Attempt:
    call: LLMCallRecord
    converted: Any  # ConvertedBundle · ConvertedData. 출력이 없으면 None
    failures: list[ObjectFailure]


type _Convert = Callable[[Any], tuple[Any, list[ObjectFailure], int]]


def _extract_with_retry(
    bundle: Bundle, content: str, call_llm: "_Caller", convert: _Convert
) -> tuple[list[_Attempt], _Attempt, str | None]:
    """1차 호출, 실패가 있으면 이유를 붙여 1회 재추출. (시도들, 쓸 시도, 재추출 오류)."""
    first = _run_attempt(1, content, call_llm, convert)
    attempts = [first]
    final = first
    retry_error = None
    if first.failures:
        lines = [failure.describe() for failure in first.failures]
        retry_text = build_retry_message(content, lines)
        try:
            second = _run_attempt(2, retry_text, call_llm, convert)
        except ExternalServiceError as error:
            if first.converted is None:
                raise
            retry_error = str(error)
            logger.warning("extract %s 재추출 실패, 1차 결과를 쓴다: %s", bundle.bundle_id, error)
        else:
            attempts.append(second)
            # 재추출이 출력을 못 내면 1차 결과를 쓴다
            if second.converted is not None or first.converted is None:
                final = second
    return attempts, final, retry_error


class _GMSError(ExternalServiceError):
    """`resend`: 같은 요청을 바로 다시 보내도 되는지(타임아웃은 GMS가 처리 중일 수 있어 아니다)."""

    def __init__(
        self, message: str, status_code: int | None, *, retryable: bool, resend: bool = True
    ):
        super().__init__("GMS", message, status_code=status_code, retryable=retryable)
        self.resend = retryable and resend


class _Caller:
    """GMS 호출 1회(일시 오류 재시도 포함). 출력 형식 불통과는 응답 없음(None)으로 돌려준다."""

    def __init__(
        self,
        llm: anthropic.Anthropic,
        model: str,
        system: str,
        max_attempts: int,
        wait_multiplier: float,
        output_format: type = LLMExtraction,
    ):
        self.model = model
        self._llm = llm
        self._system = system
        self._output_format = output_format
        self._retrying = Retrying(
            stop=stop_after_attempt(max_attempts),
            wait=wait_exponential(multiplier=wait_multiplier, max=60),
            retry=retry_if_exception(_is_resendable),
            before_sleep=_log_retry,
            reraise=True,
        )

    def __call__(self, content: str) -> Any:
        return self._retrying(self._call_once, content)

    def _call_once(self, content: str) -> Any:
        try:
            return self._llm.messages.parse(
                model=self.model,
                max_tokens=MAX_TOKENS,
                system=self._system,
                messages=[{"role": "user", "content": content}],
                output_config={"effort": EFFORT},
                output_format=self._output_format,
            )
        except anthropic.APIStatusError as error:
            status = error.status_code
            raise _GMSError(
                f"HTTP {status}", status, retryable=status == 429 or status >= 500
            ) from None
        except anthropic.APITimeoutError:
            raise _GMSError("APITimeoutError", None, retryable=True, resend=False) from None
        except anthropic.APIConnectionError as error:
            raise _GMSError(type(error).__name__, None, retryable=True) from None
        except (ValidationError, json.JSONDecodeError) as error:
            # 출력이 형식에 맞지 않음(잘린 JSON 등). 응답이 없어 이 호출의 사용량은 기록되지 않는다.
            # 다시 부르기 전에 원인을 볼 수 있게 예외 종류와 내용 앞부분을 남긴다(494 정선 B14)
            logger.warning(
                "GMS 출력이 형식에 맞지 않음(%s): %s. 이 호출의 크레딧은 처리 기록에 남지 않는다",
                type(error).__name__,
                " ".join(str(error).split())[:500],
            )
            return None


def _is_resendable(error: BaseException) -> bool:
    return isinstance(error, _GMSError) and error.resend


def _log_retry(state: RetryCallState) -> None:
    error = state.outcome.exception() if state.outcome else None
    status = getattr(error, "status_code", None)
    logger.warning("GMS 재시도 %d회째 (status=%s)", state.attempt_number, status)


def _run_attempt(attempt: int, content: str, call_llm: _Caller, convert: _Convert) -> _Attempt:
    started = time.monotonic()
    response = call_llm(content)
    model = call_llm.model
    call = _record_call(attempt, model, response, time.monotonic() - started)
    output = _find_output(response)
    if output is None:
        why = f"출력 없음(stop_reason={call.stop_reason})"
        failure = ObjectFailure(BUNDLE_TARGET, FailureReason.SCHEMA_INVALID, why)
        return _Attempt(call, None, [failure])
    converted, failures, count = convert(output)
    call = replace(call, rule_count=count, output=output.model_dump(mode="json"))
    return _Attempt(call, converted, failures)


def _find_output(response: Any) -> Any:
    if response is None or response.stop_reason in ("refusal", "max_tokens"):
        return None
    return response.parsed_output


def _record_call(attempt: int, model: str, response: Any, seconds: float) -> LLMCallRecord:
    usage = getattr(response, "usage", None)
    input_tokens = getattr(usage, "input_tokens", 0) or 0
    output_tokens = getattr(usage, "output_tokens", 0) or 0
    cache_write = getattr(usage, "cache_creation_input_tokens", 0) or 0
    cache_read = getattr(usage, "cache_read_input_tokens", 0) or 0
    credits = estimate_credits(
        model,
        input_tokens,
        output_tokens,
        cache_write_tokens=cache_write,
        cache_read_tokens=cache_read,
    )
    return LLMCallRecord(
        attempt=attempt,
        model=model,
        prompt_version=PROMPT_VERSION,
        stop_reason=getattr(response, "stop_reason", None),
        input_tokens=input_tokens,
        output_tokens=output_tokens,
        seconds=round(seconds, 1),
        est_credits=credits,
        request_id=getattr(response, "_request_id", None),
        cache_creation_input_tokens=cache_write,
        cache_read_input_tokens=cache_read,
    )

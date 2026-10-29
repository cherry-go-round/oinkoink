"""묶음 1개 → Sonnet 구조화 출력 → 스키마 객체 → (실패 시) 그 묶음만 1회 재추출(P5, P6 재추출 경로).

- 호출: GMS Claude(`gms_extract_model`, effort medium), `messages.parse` + `LLMExtraction`.
- 추출 호출은 SDK 재시도를 끈다(`create_extract_client`). GMS가 늦게 답할 때 SDK가 다시
  보내면 앞 요청도 과금됐다(PoC 154, 10/26). 타임아웃·429·5xx는
  `ExternalServiceError(retryable=True)`로 올리고, 다시 부를지는 배치(229)가 정한다.
  여기서 다시 부르는 것은 검증 실패 때의 재추출 1회뿐이다.
- 거절(refusal)·출력 길이 초과(max_tokens)·출력 형식 불통과는 묶음 전체의 SCHEMA_INVALID로
  보고 재추출한다.
- `validate`: 변환된 결과를 받아 실패 목록을 돌려주는 함수. 검증(227
  `validate.create_bundle_validator`)을 worker가 넘긴다. extract/는 validate/를 import하지 않는다.
"""

import json
import logging
import time
from collections.abc import Callable
from dataclasses import dataclass, field, replace
from typing import Any

import anthropic
from pydantic import ValidationError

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
)
from oinkoink_ai.extract.llm_models import LLMExtraction
from oinkoink_ai.extract.prompts import PROMPT_VERSION, build_retry_message, build_system_prompt
from oinkoink_ai.schema.codes import FailureReason
from oinkoink_ai.schema.models import HouseholdScope, LookupTable, Rule

logger = logging.getLogger(__name__)

MAX_TOKENS = 16000
EFFORT = "medium"
# GMS 크레딧(1k 토큰당, 입력·출력 같음). PoC에서 Sonnet 1회 17.6k 토큰에 749크레딧으로 역산(10/26).
# 실제 청구와 다를 수 있어 기록용 추정치로만 쓴다
_CREDITS_PER_KTOK = {"claude-sonnet-5-5": 40, "claude-haiku-5-5": 1}

type Validator = Callable[[ConvertedBundle, Bundle], list[ObjectFailure]]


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
    rule_count: int | None = None  # 변환된 규칙 수(출력이 없으면 None). 재추출 뒤 급감 검사(P6 ⑩)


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
    track_labels: dict[str, str] = field(default_factory=dict)  # 규칙 id → 경로 표기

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
) -> BundleExtraction:
    """조건 묶음 1개에서 규칙·값참조표·세대범위를 뽑는다. 실패하면 이유를 붙여 1회만 다시 뽑는다."""
    system = build_system_prompt()
    first = _run_attempt(1, bundle.text, bundle, llm, model, system, notice_version_id, validate)
    attempts = [first]
    final = first
    if first.failures:
        lines = [failure.describe() for failure in first.failures]
        retry_text = build_retry_message(bundle.text, lines)
        second = _run_attempt(
            2, retry_text, bundle, llm, model, system, notice_version_id, validate
        )
        attempts.append(second)
        # 재추출이 출력을 못 내면 1차 결과를 쓴다
        if second.converted is not None or first.converted is None:
            final = second
    result = BundleExtraction(
        bundle_id=bundle.bundle_id,
        failures=final.failures,
        calls=[attempt.call for attempt in attempts],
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


@dataclass
class _Attempt:
    call: LLMCallRecord
    converted: ConvertedBundle | None
    failures: list[ObjectFailure]


def _run_attempt(
    attempt: int,
    content: str,
    bundle: Bundle,
    llm: anthropic.Anthropic,
    model: str,
    system: str,
    notice_version_id: str,
    validate: Validator | None,
) -> _Attempt:
    started = time.monotonic()
    try:
        response = llm.messages.parse(
            model=model,
            max_tokens=MAX_TOKENS,
            system=system,
            messages=[{"role": "user", "content": content}],
            output_config={"effort": EFFORT},
            output_format=LLMExtraction,
        )
    except anthropic.APIStatusError as error:
        status = error.status_code
        raise ExternalServiceError(
            "GMS", f"HTTP {status}", status_code=status, retryable=status == 429 or status >= 500
        ) from None
    except anthropic.APIConnectionError as error:  # 타임아웃 포함
        raise ExternalServiceError(
            "GMS", type(error).__name__, status_code=None, retryable=True
        ) from None
    except (ValidationError, json.JSONDecodeError):
        response = None  # 출력이 형식에 맞지 않음(잘린 JSON 등)
    call = _record_call(attempt, model, response, time.monotonic() - started)
    output = _find_output(response)
    if output is None:
        why = f"출력 없음(stop_reason={call.stop_reason})"
        failure = ObjectFailure(BUNDLE_TARGET, FailureReason.SCHEMA_INVALID, why)
        return _Attempt(call, None, [failure])
    converted = convert_extraction(output, bundle, notice_version_id=notice_version_id)
    call = replace(call, rule_count=len(converted.rules))
    failures = list(converted.failures)
    if validate is not None:
        failures += validate(converted, bundle)
    return _Attempt(call, converted, failures)


def _find_output(response: Any) -> LLMExtraction | None:
    if response is None or response.stop_reason in ("refusal", "max_tokens"):
        return None
    return response.parsed_output


def _record_call(attempt: int, model: str, response: Any, seconds: float) -> LLMCallRecord:
    usage = getattr(response, "usage", None)
    input_tokens = getattr(usage, "input_tokens", 0) or 0
    output_tokens = getattr(usage, "output_tokens", 0) or 0
    credits = round((input_tokens + output_tokens) / 1000 * _CREDITS_PER_KTOK.get(model, 0))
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
    )

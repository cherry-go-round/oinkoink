"""판정 엔진이 주고받는 값과 조건 결과 타입(S15P31A303-270 설계 4절 values.py).

피연산자 값은 다섯 중 하나다. 있음(`Known`), 빠짐(`Missing`, 사용자가 아직 입력하지 않음),
모름(`Unknown`, 사용자가 "모름"을 고름, 결정 4), 해당 없음(`NotApplicable`, 앞 답 때문에 묻지
않음, -414 D5), 판정 불가(`Unjudgeable`, 표 밖·단위 다름·미지원 피연산자처럼 엔진이 계산할 수
없음). 칸 이름은 182 정답 README를 따라 본인은 `applicant_monthly_income`, 세대원은
`M1.monthly_income`으로 적는다.
"""

from __future__ import annotations

from dataclasses import dataclass
from datetime import date, datetime
from typing import Any

from oinkoink_ai.judgment.contract import REASON_SIDE, ConditionResult, ReasonCode


@dataclass(frozen=True)
class Known:
    value: Any
    unit: str | None = None


@dataclass(frozen=True)
class Missing:
    fields: tuple[str, ...]


@dataclass(frozen=True)
class Unknown:
    fields: tuple[str, ...]


@dataclass(frozen=True)
class NotApplicable:
    fields: tuple[str, ...]


@dataclass(frozen=True)
class Unjudgeable:
    reason: ReasonCode


type Value = Known | Missing | Unknown | NotApplicable | Unjudgeable


def merge_values(values: list[Value]) -> Value | None:
    """값이 아닌 것이 섞였으면 합친 결과(빠짐 > 모름 > 해당 없음 > 판정 불가, 결정 D2·-414 D5).
    모두 있으면 None."""
    missing = [f for v in values if isinstance(v, Missing) for f in v.fields]
    if missing:
        return Missing(dedupe(missing))
    unknown = [f for v in values if isinstance(v, Unknown) for f in v.fields]
    if unknown:
        return Unknown(dedupe(unknown))
    not_applicable = [f for v in values if isinstance(v, NotApplicable) for f in v.fields]
    if not_applicable:
        return NotApplicable(dedupe(not_applicable))
    return next((v for v in values if isinstance(v, Unjudgeable)), None)


@dataclass(frozen=True)
class Outcome:
    """조건식(또는 그 일부) 하나의 결과. 사유·빠진 칸·모름 칸은 그 결과를 낸 쪽 것만 담는다(D1)."""

    result: ConditionResult
    reasons: tuple[ReasonCode, ...] = ()
    missing_fields: tuple[str, ...] = ()
    unknown_fields: tuple[str, ...] = ()


MET = Outcome("MET")
NOT_MET = Outcome("NOT_MET")


def build_value_outcome(value: Missing | Unknown | NotApplicable | Unjudgeable) -> Outcome:
    """값이 없어 비교하지 못했을 때의 결과. 빠짐 → NEEDS_INPUT, 모름·판정 불가 → NEEDS_REVIEW,
    해당 없음 → NOT_APPLICABLE(-270 D5). 모름은 칸 이름을 남긴다(-414 D4)."""
    if isinstance(value, Missing):
        return Outcome("NEEDS_INPUT", ("FIELD_MISSING",), value.fields)
    if isinstance(value, Unknown):
        return Outcome("NEEDS_REVIEW", ("USER_UNKNOWN",), unknown_fields=value.fields)
    if isinstance(value, NotApplicable):
        return Outcome("NOT_APPLICABLE")
    return Outcome("NEEDS_REVIEW", (value.reason,))


def pick_main_reason(reasons: tuple[ReasonCode, ...]) -> ReasonCode | None:
    """대표 사유: 사용자 쪽 > 공고 원문 쪽 > 시스템 쪽, 같은 쪽이면 앞의 것(EVD-01)."""
    return min(reasons, key=lambda r: REASON_SIDE[r]) if reasons else None


def dedupe[T](items: list[T] | tuple[T, ...]) -> tuple[T, ...]:
    """순서를 지키며 중복을 뺀다."""
    return tuple(dict.fromkeys(items))


def to_date(value: Any) -> date | None:
    """날짜 값이면 date, 아니면 None. 사용자 칸은 ISO 문자열("1998-05-10")로 온다."""
    if isinstance(value, datetime):
        return value.date()
    if isinstance(value, date):
        return value
    if isinstance(value, str):
        try:
            return date.fromisoformat(value)
        except ValueError:
            return None
    return None

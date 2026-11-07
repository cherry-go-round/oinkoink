"""계산 칼럼(카탈로그 5-1·5-2)을 재료 칼럼으로 계산한다(S15P31A303-416).

계산 칼럼은 묻지 않는다. 재료가 비면 재료 칼럼이 빠진 칸이 되어 재료만 묻고, 모름이면 확인 필요다.
해당 없음은 칼럼마다 식이 정한 값이다(미혼이면 맞벌이 아님). 식은 BE가 아니라 엔진이 계산해 엔진
버전과 같이 기록된다. 요청에 값이 있으면 그 값을 먼저 쓴다(BE는 보내지 않고 시험 요청만 넣는다).
"""

from __future__ import annotations

from collections.abc import Callable
from datetime import date
from typing import Any

from oinkoink_ai.judgment.context import JudgmentContext
from oinkoink_ai.judgment.values import (
    Known,
    NotApplicable,
    Unjudgeable,
    Value,
    merge_values,
    to_date,
)

# 세대범위로 판정한다. 합계는 사람별 값을 엔진이 범위로 합치므로 계산하지 않는다(11/05 지영 결정)
HOUSEHOLD_TOTAL_COLUMNS = frozenset(
    {
        "household_monthly_income",
        "household_total_assets",
        "household_car_value",
        "parents_monthly_income",
        "parents_total_assets",
        "parents_car_value",
        "is_homeless_household_member",
        "parents_are_homeless",
    }
)
# 재료가 카탈로그에 없어 계산하지 않는다. 묻지 않고 확인 필요다
NO_MATERIAL_COLUMNS = frozenset(
    {
        "is_senior_parent_support",
        "senior_parent_birth_date",
        "senior_parent_is_household_head",
        "senior_parent_homeless_status",
        "youth_type",
        "household_head_relationship",
        "is_permanent_rental_contract_holder",
        "spouse_has_subscription_account",
        "is_senior_or_disabled_for_barrier_free",
        "is_current_lh_tenant_in_same_type",
        "has_existing_public_rental_contract",
        "previous_same_type_contract_count",
        "prior_happy_housing_residence_months",
        "industrial_complex_workplace_sigungu",
    }
)
_BENEFIT_CODES = ("LIVELIHOOD", "MEDICAL", "HOUSING", "EDUCATION")
_BASIC_LIVELIHOOD_CODES = frozenset({"LIVELIHOOD", "MEDICAL", "HOUSING"})
_NOT_APPLICABLE_LIST: list[str] = []


def read_user_field(name: str, ctx: JudgmentContext) -> Value:
    """본인 칸 값. 계산 칼럼이면 계산한다. 요청에 값·상태가 있으면 그것을 먼저 쓴다."""
    subject = ctx.self_subject
    has_answer = (
        subject.facts.get(name) is not None
        or name in subject.unknown_fields
        or name in subject.not_applicable_fields
    )
    if has_answer:
        return subject.get_fact(name)
    compute = _COMPUTE.get(name)
    if compute is not None:
        return compute(ctx)
    if name in HOUSEHOLD_TOTAL_COLUMNS or name in NO_MATERIAL_COLUMNS:
        return Unjudgeable("UNSUPPORTED")
    return subject.get_fact(name)


def _read(ctx: JudgmentContext, name: str) -> Value:
    return ctx.self_subject.get_fact(name)


def _read_list(ctx: JudgmentContext, name: str) -> Value:
    """목록 칸. 해당 없음(7-1 「해당 없음」 등)은 빈 목록과 같다."""
    value = _read(ctx, name)
    return Known(_NOT_APPLICABLE_LIST) if isinstance(value, NotApplicable) else value


def _read_flag(ctx: JudgmentContext, name: str) -> Value:
    """예·아니오 칸. 해당 없음은 아니오다."""
    value = _read(ctx, name)
    return Known(False) if isinstance(value, NotApplicable) else value


def _apply_list(ctx: JudgmentContext, name: str, check: Callable[[list[Any]], Any]) -> Value:
    value = _read_list(ctx, name)
    if not isinstance(value, Known):
        return value
    if not isinstance(value.value, list | tuple):
        return Unjudgeable("UNSUPPORTED")
    return Known(check(list(value.value)))


def _compute_has_dual_income(ctx: JudgmentContext) -> Value:
    spouse = _read(ctx, "spouse_monthly_income")
    if isinstance(spouse, NotApplicable):
        return Known(False)
    married = _read_flag(ctx, "is_married_or_engaged")
    if isinstance(married, Known) and married.value is False:
        return Known(False)
    own = _read(ctx, "applicant_monthly_income")
    blocked = merge_values([own, spouse])
    if blocked is not None:
        return blocked
    if isinstance(own, Known) and isinstance(spouse, Known):
        return Known(own.value > 0 and spouse.value > 0)
    return Unjudgeable("UNSUPPORTED")


def _compute_household_size(ctx: JudgmentContext) -> Value:
    """본인 + 배우자 + 인원 칸 + 자녀 행(태아 포함). 온보딩 세대원 행은 인원 칸으로 세어 두 번 세지
    않고, 따로 사는 가족은 넣지 않는다. 공고가 태아를 빼는 경우는 규칙의 세대범위가 정한다."""
    married = _read_flag(ctx, "is_married_or_engaged")
    registered = _read_flag(ctx, "has_co_registered_members")
    counts: Value = Known({})
    if isinstance(registered, Known) and registered.value:
        counts = _read(ctx, "co_registered_counts")
        if isinstance(counts, NotApplicable):
            counts = Known({})
    blocked = merge_values([married, registered, counts])
    if blocked is not None:
        return blocked
    if not (isinstance(counts, Known) and isinstance(counts.value, dict)):
        return Unjudgeable("UNSUPPORTED")
    children = sum(m.relation == "CHILD" for m in ctx.request.person.members)
    spouse = 1 if isinstance(married, Known) and married.value else 0
    return Known(1 + spouse + sum(int(n) for n in counts.value.values()) + children)


def _compute_join_period(ctx: JudgmentContext) -> Value:
    joined = _read(ctx, "subscription_join_date")
    if not isinstance(joined, Known):
        return joined
    start = to_date(joined.value)
    if start is None:
        return Unjudgeable("UNSUPPORTED")
    return Known(_count_months(start, ctx.judge_date))


def _count_months(start: date, end: date) -> int:
    months = (end.year - start.year) * 12 + end.month - start.month
    return months - 1 if end.day < start.day else months


def _compute_expecting_marriage(ctx: JudgmentContext) -> Value:
    return _read_flag(ctx, "is_engaged")


def _compute_single_parent(ctx: JudgmentContext) -> Value:
    married = _read_flag(ctx, "is_married_or_engaged")
    children = _read_flag(ctx, "has_children")
    blocked = merge_values([married, children])
    if blocked is not None:
        return blocked
    if isinstance(married, Known) and isinstance(children, Known):
        return Known(married.value is False and children.value is True)
    return Unjudgeable("UNSUPPORTED")


def _compute_pregnant(ctx: JudgmentContext) -> Value:
    children = _read_flag(ctx, "has_children")
    if not isinstance(children, Known):
        return children
    return Known(any(s.facts.get("is_fetus") is True for s in ctx.list_member_subjects()))


def _compute_lives_with_parents(ctx: JudgmentContext) -> Value:
    registered = _read_flag(ctx, "has_co_registered_members")
    if not isinstance(registered, Known):
        return registered
    if not registered.value:
        return Known(False)
    return _apply_list(ctx, "co_registered_relations", lambda codes: "PARENT" in codes)


def _compute_living_alone(ctx: JudgmentContext) -> Value:
    size = _compute_household_size(ctx)
    return Known(size.value == 1) if isinstance(size, Known) else size


def _compute_spouse_separate(ctx: JudgmentContext) -> Value:
    married = _read_flag(ctx, "is_married_or_engaged")
    if not isinstance(married, Known):
        return married
    if not married.value:
        return Known(False)
    registered = _read_flag(ctx, "has_co_registered_members")
    if not isinstance(registered, Known):
        return registered
    if not registered.value:
        return Known(True)
    return _apply_list(ctx, "co_registered_relations", lambda codes: "SPOUSE" not in codes)


def _compute_workplace_in_region(ctx: JudgmentContext) -> Value:
    """근무지가 그 모집단위 지역 안인지. 모집단위가 정해지지 않았으면 공고 모집단위 중 하나다."""
    sido = _read(ctx, "workplace_sido")
    sigungu = _read(ctx, "workplace_sigungu")
    if not isinstance(sido, Known):
        return sido
    units = [ctx.current_unit] if ctx.current_unit else list(ctx.extraction.recruit_unit)
    located = [u for u in units if u is not None and (u.sido or u.sigungu)]
    if not located:
        return Unjudgeable("NO_EVIDENCE")
    if any(u.sigungu for u in located) and not isinstance(sigungu, Known):
        return sigungu
    place = sigungu.value if isinstance(sigungu, Known) else None
    return Known(any(_is_in_unit(sido.value, place, u.sido, u.sigungu) for u in located))


def _is_in_unit(sido: Any, sigungu: Any, unit_sido: str | None, unit_sigungu: str | None) -> bool:
    if unit_sido and str(sido) != unit_sido:
        return False
    if not unit_sigungu:
        return True
    # 사용자 칸은 시·도를 붙인 이름(「경기도 의정부시」)이고 모집단위는 원문 표기다
    return str(sigungu) == unit_sigungu or str(sigungu).endswith(f" {unit_sigungu}")


def _compute_sido_of(ctx: JudgmentContext, sigungu_key: str) -> Value:
    """시·군·구 값(「강원특별자치도 정선군」)의 시·도 부분. 배우자는 시·도 칸을 묻지 않는다(501)."""
    sigungu = _read(ctx, sigungu_key)
    if not isinstance(sigungu, Known):
        return sigungu
    sido = str(sigungu.value).strip().split(" ", 1)[0]
    return Known(sido) if sido else Unjudgeable("NO_EVIDENCE")


_COMPUTE: dict[str, Callable[[JudgmentContext], Value]] = {
    "has_dual_income": _compute_has_dual_income,
    "household_size": _compute_household_size,
    "subscription_join_period_months": _compute_join_period,
    "recipient_benefit_types": lambda ctx: _apply_list(
        ctx, "welfare_qualifications", lambda codes: [c for c in codes if c in _BENEFIT_CODES]
    ),
    "is_near_poor": lambda ctx: _apply_list(
        ctx, "welfare_qualifications", lambda codes: "NEAR_POOR" in codes
    ),
    "is_single_parent_support_target": lambda ctx: _apply_list(
        ctx, "welfare_qualifications", lambda codes: "SINGLE_PARENT" in codes
    ),
    "is_basic_livelihood_recipient": lambda ctx: _apply_list(
        ctx, "welfare_qualifications", lambda codes: bool(_BASIC_LIVELIHOOD_CODES & set(codes))
    ),
    "household_has_registered_disabled": lambda ctx: _apply_list(
        ctx, "registered_disabled_relations", bool
    ),
    "is_expecting_marriage": _compute_expecting_marriage,
    "is_single_parent": _compute_single_parent,
    "is_pregnant": _compute_pregnant,
    "lives_with_parents": _compute_lives_with_parents,
    "is_living_alone": _compute_living_alone,
    "spouse_registered_separately": _compute_spouse_separate,
    "workplace_in_housing_region": _compute_workplace_in_region,
    "spouse_residence_sido": lambda ctx: _compute_sido_of(ctx, "spouse_residence_sigungu"),
    "spouse_workplace_sido": lambda ctx: _compute_sido_of(ctx, "spouse_workplace_sigungu"),
}
# 세대원 칸 `is_fetus`는 `context.py`가 행마다 계산한다
COMPUTED_COLUMNS = frozenset(_COMPUTE) | {"children[].is_fetus"}

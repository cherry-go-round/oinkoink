"""피연산자 13종 → 값(설계 4절 operands.py, 스키마 4.4).

`unit_attr`는 판정 중인 모집단위의 칸이다(-386, D20). `doc_state`는 다른 서류의 선별 결과로,
서류 조건 안에서만 읽는다(-385, D19). 자격 규칙 안에서는 판정 불가다. 단위는 변환하지 않고 값에
붙여 두기만 한다(D9).
"""

from __future__ import annotations

from typing import Any

from oinkoink_ai.judgment.context import UNJUDGEABLE_FIELD_PREFIXES, JudgmentContext, Subject
from oinkoink_ai.judgment.derived import read_user_field
from oinkoink_ai.judgment.household import list_scope_members
from oinkoink_ai.judgment.values import (
    Known,
    Missing,
    NotApplicable,
    Unjudgeable,
    Value,
    merge_values,
    to_date,
)
from oinkoink_ai.schema.expr import (
    AggOperand,
    ConstOperand,
    ContextOperand,
    DateDiffOperand,
    DerivedOperand,
    DocStateOperand,
    LookupOperand,
    MemberOperand,
    NoticeOperand,
    Operand,
    PointsSelectedOperand,
    SelectedOperand,
    UnitAttrOperand,
    UserOperand,
)
from oinkoink_ai.schema.models import RecruitUnit

UNSUPPORTED = Unjudgeable("UNSUPPORTED")
# `unit_attr`로 읽을 수 있는 모집단위 칸(스키마 RecruitUnit)
UNIT_ATTRS = ("sido", "sigungu", "gu", "unit_kind", "name", "criteria_group")
# 공급 배정의 주택형(667). 모집단위 칸이 아니라 공급 배정마다 계산할 때 그 배정의 주택형이다
HOUSE_TYPE_ATTR = "house_type"


def resolve_operand(operand: Operand, ctx: JudgmentContext) -> Value:
    match operand:
        case UserOperand(user=name):
            return read_user_field(name, ctx)
        case MemberOperand(member=name):
            # 세대원 값은 한정자·세대범위 구성원 조건 안에서만 읽는다
            if ctx.current_member is None:
                return UNSUPPORTED
            return ctx.current_member.get_fact(name)
        case AggOperand():
            return _resolve_agg(operand, ctx)
        case DerivedOperand():
            return _resolve_derived(operand, ctx)
        case LookupOperand():
            return _resolve_lookup(operand, ctx)
        case ConstOperand(const=value, unit=unit):
            return Known(value, unit)
        case NoticeOperand():
            if not ctx.is_notice_date_confirmed:
                return Unjudgeable("BASE_DATE_UNKNOWN")
            return Known(ctx.notice_version.notice_date)
        case ContextOperand():
            return Known(ctx.judge_date)
        case DateDiffOperand():
            return _resolve_date_diff(operand, ctx)
        case PointsSelectedOperand(points_selected=code):
            if ctx.points_selected_resolver is not None:
                return ctx.points_selected_resolver(code)
            return Known(code in ctx.request.points_selected)
        case SelectedOperand(selected=key):
            value = ctx.request.selected.get(key)
            return Missing((key,)) if value is None else Known(value)
        case UnitAttrOperand(unit_attr=name):
            return _resolve_unit_attr(name, ctx)
        case DocStateOperand(doc_state=doc_id):
            if ctx.doc_state_resolver is None:
                return UNSUPPORTED
            return ctx.doc_state_resolver(doc_id)
    return UNSUPPORTED


def _resolve_unit_attr(name: str, ctx: JudgmentContext) -> Value:
    """모집단위 칸. 모집단위 없이 계산하거나 모르는 칸이면 판정 불가, 공고에 칸 값이 없으면
    근거 없음(-386). 주택형(`house_type`)은 공급 배정마다 계산할 때만 읽는다(667)."""
    if name == HOUSE_TYPE_ATTR:
        house_type = ctx.current_house_type
        return UNSUPPORTED if house_type is None else Known(house_type)
    unit = ctx.current_unit
    if unit is None or name not in UNIT_ATTRS:
        return UNSUPPORTED
    if name == "gu":
        return _resolve_unit_district(unit)
    value = getattr(unit, name)
    if value is None:
        return Unjudgeable("NO_EVIDENCE")
    return Known(str(value))


def _resolve_unit_district(unit: RecruitUnit) -> Value:
    """모집단위의 자치구·시·군 이름을 회원 칸(`residence_sigungu`)과 같은 꼴로 낸다(687).

    모집단위는 원문대로 시·도와 시·군·구를 나눠 담고(「서울특별시」·「강남구」) `gu`는 비는 일이
    많다. 회원 칸은 시·도를 붙인 이름(「서울특별시 강남구」)이라, 붙여서 「시·도 시·군·구[ 구]」로
    낸다. `gu`가 시·군·구와 다르면 뒤에 붙인다(「경기도 수원시 영통구」).
    """
    sido, sigungu, gu = ((v or "").strip() for v in (unit.sido, unit.sigungu, unit.gu))
    if not sigungu and not gu:
        return Unjudgeable("NO_EVIDENCE")
    parts = [p for p in (sigungu, gu if gu != sigungu else "") if p]
    if sido and not parts[0].startswith(sido):  # 이미 시·도가 붙은 값은 그대로 둔다
        parts.insert(0, sido)
    return Known(" ".join(parts))


def _resolve_agg(operand: AggOperand, ctx: JudgmentContext) -> Value:
    """세대원 값 집계. 한 사람이라도 값이 빠지면 빠진 칸을 모두 적고 빠짐이다(D3 1차).
    그 칸이 해당 없음인 사람은 집계에서 빼고, 모두 해당 없음이면 해당 없음이다(-414 D5)."""
    members = list_scope_members(ctx, operand.scope)
    if isinstance(members, Unjudgeable):
        return members
    if operand.member.startswith(UNJUDGEABLE_FIELD_PREFIXES):  # 사람 수와 상관없이(-460)
        return UNSUPPORTED
    if operand.agg == "count":  # 범위에 든 사람 수. 포함 여부를 모르는 사람이 있으면 모른다
        return merge_values([u for _, u in members.uncertain]) or Known(len(members.included))
    read = _read_scope_values(members.included, operand.member)
    values = [v for v in read if not isinstance(v, NotApplicable)]
    if read and not values and not members.uncertain:
        return merge_values(read) or UNSUPPORTED
    blocked = merge_values(values + [u for _, u in members.uncertain])
    if blocked is not None:
        return blocked
    numbers = [v.value for v in values if isinstance(v, Known)]
    if not all(_is_number(n) for n in numbers):
        return UNSUPPORTED
    if operand.agg == "sum":
        return Known(sum(numbers))
    if not numbers:
        return UNSUPPORTED
    return Known(max(numbers) if operand.agg == "max" else min(numbers))


def _read_scope_values(subjects: tuple[Subject, ...], name: str) -> list[Value]:
    """합계에 쓸 사람별 값. 같은 등본 묶음 값은 묶음마다 한 번만 넣는다(-456)."""
    values: list[Value] = []
    seen: set[str | None] = set()
    for subject in subjects:
        if not subject.reads_together(name):
            values.append(subject.get_fact(name))
            continue
        assert subject.together is not None
        if subject.together.member_id in seen:
            continue
        seen.add(subject.together.member_id)
        values.append(subject.read_together_total(name))
    return values


def _resolve_derived(operand: DerivedOperand, ctx: JudgmentContext) -> Value:
    if operand.derived != "household_size":
        return UNSUPPORTED
    members = list_scope_members(ctx, operand.scope)
    if isinstance(members, Unjudgeable):
        return members
    blocked = merge_values([u for _, u in members.uncertain])
    if blocked is not None:
        return blocked
    return Known(len(members.included))


def _resolve_lookup(operand: LookupOperand, ctx: JudgmentContext) -> Value:
    """축 값으로 칸을 찾는다. 축 값 빠짐 → 빠짐, 표 밖 → 판정 불가(D8)."""
    table = ctx.find_table(operand.lookup)
    if table is None:
        return Unjudgeable("REF_UNRESOLVED")
    if {a.name for a in table.axes} != set(operand.key):
        return UNSUPPORTED
    keys = [resolve_operand(operand.key[a.name], ctx) for a in table.axes]
    blocked = merge_values(keys)
    if blocked is not None:
        return blocked
    cell_key = "|".join(_format_cell_key(k.value) for k in keys if isinstance(k, Known))
    cell = table.cells.get(cell_key)
    if cell is None:
        return UNSUPPORTED
    return Known(cell, table.unit)


def _resolve_date_diff(operand: DateDiffOperand, ctx: JudgmentContext) -> Value:
    """날짜 차. years·months는 일까지 본 내림(만 나이), days는 날 수(D6)."""
    diff = operand.date_diff
    ends = [resolve_operand(diff.from_, ctx), resolve_operand(diff.to, ctx)]
    blocked = merge_values(ends)
    if blocked is not None:
        return blocked
    start, end = (to_date(e.value) for e in ends if isinstance(e, Known))
    if start is None or end is None:
        return UNSUPPORTED
    if diff.unit == "days":
        return Known((end - start).days, "days")
    months = (end.year - start.year) * 12 + end.month - start.month
    if end.day < start.day:
        months -= 1
    if diff.unit == "months":
        return Known(months, "months")
    return Known(months // 12, "years")


def _is_number(value: Any) -> bool:
    return isinstance(value, int | float) and not isinstance(value, bool)


def _format_cell_key(value: Any) -> str:
    """값참조표 칸 키 조각. 예·아니오 축은 JSON 표기("true"·"false")로 쓴다(S15P31A303-542)."""
    if isinstance(value, bool):
        return "true" if value else "false"
    if isinstance(value, float) and value.is_integer():
        return str(int(value))
    return str(value)

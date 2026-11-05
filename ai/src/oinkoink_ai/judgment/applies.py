"""적용 대상 조건: 임대조건·일정 행이 나에게 해당하는지(-386, 계약 `Applies`).

행에 조건식(`applies_if`)이 있으면 2단계 해석기로 계산하고, 없으면 추출 키(`applies_if_key`)를
읽는다. 추출은 지금 조건식 없이 짧은 키(`RANK=1`, `INCOME=NONE`)만 쓴다. 늘 적용(`ALL`)인 행과
사람 조건이 아닌 키(`CHANNEL=ONLINE`, `OWNER=SH` 등)·모르는 키는 싣지 않는다. 화면은 이 행을
「조건에 따라 다름」으로 보인다(명세 A17 `appliesToMe: null`).
"""

from __future__ import annotations

from dataclasses import dataclass
from typing import Literal

from oinkoink_ai.judgment.context import JudgmentContext
from oinkoink_ai.judgment.contract import Applies, Rank
from oinkoink_ai.judgment.evaluate import evaluate_expr
from oinkoink_ai.judgment.rank import find_base_rank
from oinkoink_ai.judgment.values import Known, Missing, Unknown
from oinkoink_ai.schema.expr import Expr

AppliesObject = Literal["RENT_CONDITION", "SCHEDULE_ITEM"]
_ALL = "ALL"
_INCOME_VALUES = {"PRESENT", "NONE"}


@dataclass(frozen=True)
class _Row:
    object: AppliesObject
    id: str
    apply_track_id: str | None
    recruit_unit_id: str | None
    applies_if: Expr | None
    applies_if_key: str


def list_applies(
    ctx: JudgmentContext, ranks: dict[str, Rank | None], default_track_id: str
) -> list[Applies]:
    """임대조건 → 일정 순, 행은 추출 순서대로.

    `ranks`는 신청 구분별 예상 순위다. 신청 구분이 없는 행의 순위 키는 `default_track_id`(내 신청
    구분, 없으면 공고 대표 신청 구분)의 순위로 본다.
    """
    rows = [
        _Row(
            "RENT_CONDITION",
            r.rent_condition_id,
            r.apply_track_id,
            r.recruit_unit_id,
            r.applies_if,
            r.applies_if_key,
        )
        for r in ctx.extraction.rent_condition
    ] + [
        _Row(
            "SCHEDULE_ITEM",
            s.schedule_item_id,
            s.apply_track_id,
            None,
            s.applies_if,
            s.applies_if_key,
        )
        for s in ctx.extraction.schedule_item
    ]
    applies = []
    for row in rows:
        rank = ranks.get(row.apply_track_id or default_track_id)
        found = _find_applies(ctx, row, rank)
        if found is not None:
            applies.append(found)
    return applies


def _find_applies(ctx: JudgmentContext, row: _Row, rank: Rank | None) -> Applies | None:
    if row.applies_if is not None:
        return _evaluate_condition(ctx, row)
    if row.applies_if_key == _ALL:
        return None
    name, _, raw = row.applies_if_key.partition("=")
    values = [v.strip() for v in raw.split(",") if v.strip()]
    match name:
        case "RANK" if values and all(v.isdigit() for v in values):
            base = find_base_rank(ctx, rank)
            if base is None:
                return _build(row, "UNKNOWN", ["rank"])
            return _build(row, "TRUE" if str(base) in values else "FALSE")
        case "INCOME" if values and set(values) <= _INCOME_VALUES:
            return _find_income_applies(ctx, row, values)
    return None


def _evaluate_condition(ctx: JudgmentContext, row: _Row) -> Applies:
    """조건식 행. 모집단위에 붙은 행은 그 모집단위로 계산한다(`unit_attr`)."""
    assert row.applies_if is not None
    unit = ctx.find_recruit_unit(row.recruit_unit_id) if row.recruit_unit_id else None
    outcome = evaluate_expr(row.applies_if, ctx.with_unit(unit))
    if outcome.result == "MET":
        return _build(row, "TRUE")
    if outcome.result == "NOT_MET":
        return _build(row, "FALSE")
    return _build(row, "UNKNOWN", list(outcome.missing_fields))


def _find_income_applies(ctx: JudgmentContext, row: _Row, values: list[str]) -> Applies | None:
    """소득 유무는 본인 월소득(`applicant_monthly_income`)으로 본다(-386 열린 질문 3).
    0이면 NONE."""
    value = ctx.self_subject.get_fact("applicant_monthly_income")
    if isinstance(value, Missing | Unknown):
        return _build(row, "UNKNOWN", list(value.fields))
    if not isinstance(value, Known) or isinstance(value.value, bool):
        return None
    if not isinstance(value.value, int | float):
        return None
    mine = "PRESENT" if value.value > 0 else "NONE"
    return _build(row, "TRUE" if mine in values else "FALSE")


def _build(
    row: _Row, applies: Literal["TRUE", "FALSE", "UNKNOWN"], missing: list[str] | None = None
) -> Applies:
    return Applies(object=row.object, id=row.id, applies=applies, missing_fields=missing or [])

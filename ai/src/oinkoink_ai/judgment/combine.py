"""3·4·7단계 결합: 조건별 결과 → 순위 묶음 → 경로 → 공고 대표(설계 4절 combine.py).

순위 묶음은 183 R1을 따른다. 같은 묶음의 순위 부여(ASSIGN_RANK) 규칙끼리 OR로 먼저 합치고,
그 값을 공통 필수 조건·그 묶음의 다른 필수 조건과 AND로 합친다(D1 순서). 종합에 반영하지
않는 조건(counted false)과 해당 없음은 빼고 본다. 조건 결과는 효과를 반영한 요건 통과 여부라
금지 규칙(CANNOT_APPLY·VOID)도 같은 AND로 합친다(233, `evaluate.evaluate_rule`).
"""

from __future__ import annotations

from dataclasses import dataclass

from oinkoink_ai.judgment.contract import (
    REASON_SIDE,
    ConditionResult,
    OverallResult,
    ReasonCode,
)
from oinkoink_ai.judgment.evaluate import RuleEvaluation
from oinkoink_ai.schema import ExtractionResult
from oinkoink_ai.schema.codes import EffectKind
from oinkoink_ai.schema.models import ScopeUnit

# 경로·공고 대표를 고를 때의 순서(앞이 좋다)
RESULT_ORDER: tuple[OverallResult, ...] = ("ELIGIBLE", "NEEDS_INPUT", "NEEDS_REVIEW", "INELIGIBLE")
_OR_ORDER: tuple[ConditionResult, ...] = ("MET", "NEEDS_INPUT", "NEEDS_REVIEW", "NOT_MET")
_AND_ORDER: tuple[ConditionResult, ...] = ("NOT_MET", "NEEDS_INPUT", "NEEDS_REVIEW", "MET")
_OVERALL: dict[ConditionResult, OverallResult] = {
    "MET": "ELIGIBLE",
    "NOT_MET": "INELIGIBLE",
    "NEEDS_INPUT": "NEEDS_INPUT",
    "NEEDS_REVIEW": "NEEDS_REVIEW",
}


@dataclass(frozen=True)
class GroupItem:
    """AND로 합칠 항목 하나. 순위 부여 규칙 OR 묶음이면 그 값을 낸 규칙들이 함께 든다."""

    result: ConditionResult
    evaluations: tuple[RuleEvaluation, ...]
    is_assign_rank: bool = False


@dataclass(frozen=True)
class GroupResult:
    """순위 묶음 하나(순위가 없는 경로는 공통 조건만의 묶음 하나, scope_unit None)."""

    scope_unit: ScopeUnit | None
    result: OverallResult
    main_reason: ReasonCode | None
    items: tuple[GroupItem, ...]

    @property
    def deciding_items(self) -> list[GroupItem]:
        """묶음 결과를 낸 항목(D1: 결과를 낸 쪽)."""
        target = {v: k for k, v in _OVERALL.items()}[self.result]
        return [i for i in self.items if i.result == target]


@dataclass(frozen=True)
class TrackResult:
    result: OverallResult
    best: GroupResult
    groups: tuple[GroupResult, ...]

    @property
    def best_scope_unit(self) -> ScopeUnit | None:
        return None if self.result == "INELIGIBLE" else self.best.scope_unit


def evaluate_track_result(evaluations: list[RuleEvaluation]) -> TrackResult:
    """경로 결과 = 순위 묶음 중 최선, 같으면 높은 순위(D16).

    종합에 반영할 조건이 하나도 없는 경로(규칙이 추출되지 않음)는 검증된 규칙이 없으니
    NEEDS_REVIEW(NO_EVIDENCE)다(-272 열린 질문 4).
    """
    counted = [e for e in evaluations if e.counted and e.result != "NOT_APPLICABLE"]
    if not any(e.counted for e in evaluations):
        empty = GroupResult(None, "NEEDS_REVIEW", "NO_EVIDENCE", ())
        return TrackResult("NEEDS_REVIEW", empty, ())
    units = _list_scope_units(counted)
    if not units:
        group = _evaluate_group(counted, None)
        return TrackResult(group.result, group, ())
    groups = tuple(_evaluate_group(counted, u) for u in units)
    best = min(groups, key=lambda g: RESULT_ORDER.index(g.result))
    return TrackResult(best.result, best, groups)


def _list_scope_units(evaluations: list[RuleEvaluation]) -> list[ScopeUnit]:
    """순위 묶음 목록. 높은 순위(작은 값)부터, 숫자가 아닌 값은 원문 순서대로 뒤에."""
    units: dict[str, ScopeUnit] = {}
    for e in evaluations:
        unit = e.rule.scope_unit
        if unit is not None:
            units.setdefault(unit.model_dump_json(), unit)
    numbers = sorted((u for u in units.values() if isinstance(u.value, int)), key=lambda u: u.value)
    return numbers + [u for u in units.values() if not isinstance(u.value, int)]


def _evaluate_group(evaluations: list[RuleEvaluation], unit: ScopeUnit | None) -> GroupResult:
    common = [e for e in evaluations if e.rule.scope_unit is None]
    own = [e for e in evaluations if unit is not None and e.rule.scope_unit == unit]
    assign = [e for e in own if e.rule.effect.kind == EffectKind.ASSIGN_RANK]
    items = [GroupItem(e.result, (e,)) for e in common + own if e not in assign]
    if assign:
        value = next(r for r in _OR_ORDER if any(e.result == r for e in assign))
        picked = tuple(e for e in assign if e.result == value)
        items.append(GroupItem(value, picked, is_assign_rank=True))
    values = {i.result for i in items}
    result = _OVERALL[next((r for r in _AND_ORDER if r in values), "MET")]
    group = GroupResult(unit, result, None, tuple(items))
    if result not in ("NEEDS_INPUT", "NEEDS_REVIEW"):
        return group
    reasons = [
        e.main_reason
        for i in group.deciding_items
        for e in i.evaluations
        if e.main_reason is not None
    ]
    main = min(reasons, key=lambda r: REASON_SIDE[r]) if reasons else None
    return GroupResult(unit, result, main, tuple(items))


def list_decisive_rule_ids(track: TrackResult) -> list[str]:
    """경로 결과를 낸 규칙. 지원 가능이면 충족한 순위 부여 규칙(없으면 묶음 조건 전부)."""
    items = track.best.deciding_items
    if track.result == "ELIGIBLE":
        items = [i for i in items if i.is_assign_rank] or items
    return list(dict.fromkeys(e.rule_id for i in items for e in i.evaluations))


def list_track_recruit_unit_ids(extraction: ExtractionResult, apply_track_id: str) -> list[str]:
    """경로의 모집단위 = 그 경로에 공급 배정이 있는 모집단위. 공고에 공급 배정 행이 아예 없으면
    공고의 모집단위 전부(D20)."""
    if not extraction.supply_allocation:
        return [u.recruit_unit_id for u in extraction.recruit_unit]
    ids = [
        a.recruit_unit_id
        for a in extraction.supply_allocation
        if a.apply_track_id == apply_track_id and a.recruit_unit_id is not None
    ]
    return list(dict.fromkeys(ids))


def list_track_house_allocations(
    extraction: ExtractionResult, apply_track_id: str
) -> list[tuple[str | None, str]]:
    """경로의 공급 배정(모집단위, 주택형). 같은 쌍은 한 번, 공고 순서(667)."""
    pairs = [
        (a.recruit_unit_id, a.house_type)
        for a in extraction.supply_allocation
        if a.apply_track_id == apply_track_id and a.house_type
    ]
    return list(dict.fromkeys(pairs))


def rank_order(result: TrackResult) -> tuple[int, float]:
    """경로 결과를 고르는 순서. 결과가 좋은 쪽, 같으면 대표 순위가 높은(값이 작은) 쪽(667)."""
    unit = result.best_scope_unit
    rank = unit.value if unit is not None and isinstance(unit.value, int) else float("inf")
    return RESULT_ORDER.index(result.result), rank


def merge_track_results(picked: TrackResult, others: list[TrackResult]) -> TrackResult:
    """주택형마다 계산한 경로 결과의 순위 묶음을 모은다(667). 순위 묶음마다 주택형 중 가장 좋은
    결과다(「주택형 중 하나라도 그 순위면 지원 가능」). 경로 결과·대표 묶음은 고른 주택형 것이다."""
    best: dict[str, GroupResult] = {}
    for result in [picked, *others]:
        for group in result.groups:
            key = group.scope_unit.model_dump_json() if group.scope_unit else ""
            held = best.get(key)
            if held is None or RESULT_ORDER.index(group.result) < RESULT_ORDER.index(held.result):
                best[key] = group
    if not best:
        return picked
    groups = sorted(
        best.values(),
        key=lambda g: (
            not isinstance(g.scope_unit.value, int) if g.scope_unit else True,
            g.scope_unit.value if g.scope_unit and isinstance(g.scope_unit.value, int) else 0,
        ),
    )
    return TrackResult(picked.result, picked.best, tuple(groups))


def pick_best_track_id(
    results: list[tuple[str, OverallResult, bool]], my_apply_track_id: str | None
) -> str:
    """공고 대표 경로(D23). (경로 id, 결과, 식별 MATCH 여부)는 공고 순서다. 결과가 같으면
    내 신청 경로 → MATCH 경로 → 공고 순서."""
    ranked = sorted(
        enumerate(results),
        key=lambda x: (
            RESULT_ORDER.index(x[1][1]),
            x[1][0] != my_apply_track_id,
            not x[1][2],
            x[0],
        ),
    )
    return ranked[0][1][0]

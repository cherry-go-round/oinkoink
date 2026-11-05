"""5단계 예상 가점(설계 4절 points.py, D25·D26).

경로의 가점·감점 규칙을 조건식 해석기로 계산하고, 같은 배점 항목의 구간별 규칙을 한 항목으로
묶는다. 가점 규칙은 자격 조건(`conditions`)에 싣지 않는다(D13). 받으려는 배점 항목
(`points_selected`)은 점수를 바꾸지 않고 서류 선별(-385)에서 쓴다.
"""

from __future__ import annotations

from dataclasses import dataclass

from oinkoink_ai.judgment.combine import TrackResult
from oinkoink_ai.judgment.context import JudgmentContext
from oinkoink_ai.judgment.contract import PointItem, Points, Rank, ReasonCode
from oinkoink_ai.judgment.evaluate import RuleEvaluation, evaluate_rule
from oinkoink_ai.judgment.rank import find_base_rank
from oinkoink_ai.judgment.values import dedupe, pick_main_reason
from oinkoink_ai.schema.codes import EffectKind
from oinkoink_ai.schema.models import Rule, SelectionMethod

POINTS_EFFECTS = (EffectKind.ADD_POINTS, EffectKind.SUBTRACT_POINTS)


@dataclass(frozen=True)
class PointsJudgment:
    """경로 하나의 가점과 그 계산에 쓴 규칙 평가(물을 칸 ④·판정 기준일이 다시 쓴다)."""

    points: Points | None
    evaluations: list[RuleEvaluation]
    undetermined: list[RuleEvaluation]


def build_points(
    ctx: JudgmentContext,
    apply_track_id: str,
    track: TrackResult,
    rank: Rank | None,
    selection_methods: list[SelectionMethod],
) -> PointsJudgment:
    """위에서부터 처음 맞는 것(D25).

    ① 선정방식 행이 없거나 경로 INELIGIBLE → 비움 ② steps에 POINTS가 없음 → applicable false
    ③ 그 밖 → 항목별 계산
    """
    if not selection_methods or track.result == "INELIGIBLE":
        return PointsJudgment(None, [], [])
    if not any("POINTS" in m.steps for m in selection_methods):
        return PointsJudgment(Points(applicable=False), [], [])

    base_rank = find_base_rank(ctx, rank)
    rules = [
        r
        for r in ctx.extraction.rule
        if r.apply_track_id in (None, apply_track_id) and r.effect.kind in POINTS_EFFECTS
    ]
    groups: dict[str, list[Rule]] = {}
    for rule in sorted(rules, key=lambda r: r.source_order):
        groups.setdefault(_get_item_code(rule), []).append(rule)

    items: list[PointItem] = []
    evaluations: list[RuleEvaluation] = []
    undetermined: list[RuleEvaluation] = []
    for code, grouped in groups.items():
        built = _build_item(ctx, apply_track_id, code, grouped, base_rank)
        if built is None:
            continue
        item, item_evaluations, asked = built
        items.append(item)
        evaluations += item_evaluations
        undetermined += asked

    has_undetermined = any(i.state == "UNDETERMINED" for i in items)
    # 가점 집계 조건·효과 결합은 1차에 계산하지 않는다(D25)
    uncombined = any(
        m.points_condition is not None or m.effect_combination is not None
        for m in selection_methods
    )
    points_max = next((m.points_max for m in selection_methods if m.points_max is not None), None)
    points = Points(
        applicable=True,
        items=items,
        total_known=None if uncombined else _sum_known_points(items, groups),
        max=points_max,
        undetermined=has_undetermined or uncombined,
    )
    return PointsJudgment(points, evaluations, undetermined)


def _sum_known_points(items: list[PointItem], groups: dict[str, list[Rule]]) -> int:
    """정해진 점수의 합. 같은 중복 묶음은 가장 높은 점수 하나만 더한다(396)."""
    total = 0
    best: dict[str, int] = {}
    for item in items:
        if item.state != "SCORED" or item.points is None:
            continue
        group = groups[item.item_code][0].points_exclusive_group
        if group is None:
            total += item.points
        else:
            best[group] = max(best.get(group, item.points), item.points)
    return total + sum(best.values())


def _get_item_code(rule: Rule) -> str:
    """배점 항목 코드(D26). 스키마가 가점·감점 규칙에 필수로 둔다(229, 3.2 P34)."""
    return rule.points_item or rule.rule_id


def _build_item(
    ctx: JudgmentContext,
    apply_track_id: str,
    item_code: str,
    rules: list[Rule],
    base_rank: int | None,
) -> tuple[PointItem, list[RuleEvaluation], list[RuleEvaluation]] | None:
    """항목 하나(D26). 순위가 붙은 규칙은 가점 기준 순위의 것만 남기고, 남은 규칙이 없으면 None.

    기준 순위를 모르면 순위가 붙은 규칙의 항목은 UNDETERMINED다. 이때 물을 칸은 내지 않는다.
    순위는 자격 칸(①~③)을 답하면 정해진다.
    """
    ranked = [r for r in rules if _get_rank(r) is not None]
    rank_unknown = bool(ranked) and base_rank is None
    if ranked and base_rank is not None:
        rules = [r for r in rules if _get_rank(r) in (None, base_rank)]
        if not rules:
            return None

    evaluations = [evaluate_rule(r, ctx) for r in rules]
    met = [e for e in evaluations if e.result == "MET"]
    open_ = [e for e in evaluations if e.result not in ("MET", "NOT_MET", "NOT_APPLICABLE")]
    if rank_unknown:
        state, points, open_ = "UNDETERMINED", None, []
        reasons: tuple[ReasonCode, ...] = ("FIELD_MISSING",)
        missing: tuple[str, ...] = ("rank",)
    elif met:
        state, points = "SCORED", max((_get_points(e.rule) for e in met), key=abs)
        reasons, missing, open_ = (), (), []
    elif open_:
        state, points = "UNDETERMINED", None
        reasons = dedupe([r for e in open_ for r in e.reasons])
        missing = dedupe([f for e in open_ for f in e.missing_fields])
    else:
        state, points, reasons, missing = "NOT_MET", 0, (), ()

    subtract = all(r.effect.kind == EffectKind.SUBTRACT_POINTS for r in rules)
    first = rules[0]
    item = PointItem(
        item_code=item_code,
        label=first.points_item_label or first.source_label,
        points=points,
        max_points=0 if subtract else max(_get_points(r) for r in rules),
        state=state,
        rule_ids=[r.rule_id for r in rules],
        missing_fields=list(missing),
        reasons=list(reasons),
        main_reason=pick_main_reason(reasons),
        evidence_clause_ids=list(dedupe([c for r in rules for c in r.evidence_clause_ids])),
        proof_doc_requirement_ids=_list_proof_doc_ids(ctx, apply_track_id, rules),
    )
    # 확인 필요(NEEDS_REVIEW)는 사용자 답으로 풀리지 않으니 묻지 않는다(D15)
    asked = [e for e in open_ if e.result == "NEEDS_INPUT"]
    return item, evaluations, asked


def _get_rank(rule: Rule) -> int | None:
    unit = rule.scope_unit
    if unit is None or unit.kind != "RANK" or not isinstance(unit.value, int):
        return None
    return unit.value


def _get_points(rule: Rule) -> int:
    """규칙 점수. 감점은 음수다(D25)."""
    value = rule.effect.value
    points = int(value) if isinstance(value, int | float) else 0
    return -abs(points) if rule.effect.kind == EffectKind.SUBTRACT_POINTS else points


def _list_proof_doc_ids(ctx: JudgmentContext, apply_track_id: str, rules: list[Rule]) -> list[str]:
    """서류요건 `supports_rule_ids`가 항목의 규칙을 가리키면 증빙 서류다(D25)."""
    rule_ids = {r.rule_id for r in rules}
    return [
        d.doc_requirement_id
        for d in ctx.extraction.doc_requirement
        if d.apply_track_id in (None, apply_track_id) and rule_ids & set(d.supports_rule_ids or [])
    ]

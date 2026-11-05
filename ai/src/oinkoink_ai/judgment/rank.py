"""4단계 예상 순위(설계 4절 rank.py, D16·D21)."""

from __future__ import annotations

from oinkoink_ai.judgment.combine import TrackResult
from oinkoink_ai.judgment.context import JudgmentContext
from oinkoink_ai.judgment.contract import Rank
from oinkoink_ai.judgment.evaluate import RuleEvaluation
from oinkoink_ai.schema.codes import EffectKind
from oinkoink_ai.schema.models import SelectionMethod


def build_rank(
    track: TrackResult,
    evaluations: list[RuleEvaluation],
    selection_methods: list[SelectionMethod],
) -> Rank | None:
    """위에서부터 처음 맞는 것(D21).

    ① 경로 INELIGIBLE → NONE ② 순위 부여 규칙이 있음 → D16 ③ 선정방식 행이 없음 → 비움
    ④ 선정방식에 RANK 단계가 있는데 순위 규칙이 없음 → UNDETERMINED(추출 누락일 수 있음)
    ⑤ LOTTERY 단계 → LOTTERY ⑥ 그 밖(선착순 등) → NO_RANK_STEP
    """
    if track.result == "INELIGIBLE":
        return Rank(state="NONE")
    if any(e.rule.effect.kind == EffectKind.ASSIGN_RANK for e in evaluations):
        return _build_ranked(track)
    steps = {s for m in selection_methods for s in m.steps}
    if not selection_methods:
        return None
    if "RANK" in steps:
        return Rank(state="UNDETERMINED")
    if "LOTTERY" in steps:
        return Rank(state="LOTTERY")
    return Rank(state="NO_RANK_STEP")


def _build_ranked(track: TrackResult) -> Rank:
    """경로 결과를 낸 묶음이 지원 가능이면 그 순위, 근거는 충족한 순위 부여 규칙(D16·D31)."""
    unit = track.best.scope_unit
    if track.result != "ELIGIBLE" or unit is None or not isinstance(unit.value, int):
        return Rank(state="UNDETERMINED")
    basis = [
        e for i in track.best.items if i.is_assign_rank and i.result == "MET" for e in i.evaluations
    ]
    return Rank(
        state="RANKED",
        value=unit.value,
        basis_rule_ids=[e.rule_id for e in basis],
        evidence_clause_ids=list(dict.fromkeys(c for e in basis for c in e.evidence_clause_ids)),
    )


def find_base_rank(ctx: JudgmentContext, rank: Rank | None) -> int | None:
    """가점·적용 대상 조건의 기준 순위: 신청서에서 고른 순위 → 예상 순위(RANKED) → 없음(D25)."""
    selected = ctx.request.selected.get("rank")
    if selected is not None and selected.isdigit():
        return int(selected)
    if rank is not None and rank.state == "RANKED":
        return rank.value
    return None

"""6단계 물을 칸: 경로별 목록과 공고 단위로 합친 목록(설계 4절 ask.py, D15·D24).

결과를 바꿀 수 있는 칸만 묻는다(결정 3). 확정 미충족 묶음·NEEDS_REVIEW 조건·이미 MET인 순위
부여 규칙 묶음의 칸, 경로 결과를 낸 묶음이 지원 가능이면 그보다 낮은 순위 묶음의 칸은 뺀다.
순서는 ① 경로 식별 칸 ② 순위가 없는 공통 조건 칸 ③ 순위 묶음 칸(높은 순위부터) ④ 가점 칸(-275,
미확정 항목의 입력 필요 규칙)이고, 같은 단계 안은 규칙 원문 순서(source_order), 같은 칸은 한 번만
둔다. 앞 단계에 이미 있는 칸이면 ④에 다시 두지 않는다.
"""

from __future__ import annotations

import dataclasses
from dataclasses import dataclass, replace
from typing import get_args

from oinkoink_ai.judgment.combine import TrackResult
from oinkoink_ai.judgment.contract import (
    AskField,
    AskPurpose,
    Identification,
    NoticeAskField,
)
from oinkoink_ai.judgment.contract import ScopeUnit as ContractScopeUnit
from oinkoink_ai.judgment.evaluate import RuleEvaluation
from oinkoink_ai.schema.codes import JudgmentMethod
from oinkoink_ai.schema.expr import SelectedOperand
from oinkoink_ai.schema.models import ScopeUnit

_PHASES: tuple[AskPurpose, ...] = ("TRACK_ID", "ELIGIBILITY", "RANK", "POINTS")
# 신청 선택값 피연산자가 빠지면 빠진 칸 이름이 이 키다(operands.py)
_SELECTED_KEYS = set(get_args(SelectedOperand.model_fields["selected"].annotation))


@dataclass
class _Ask:
    """칸 하나를 모으는 중간 모양. 같은 칸(kind·field·member_id·rule_id)은 하나로 합친다."""

    purpose: AskPurpose
    kind: str
    field: str | None = None
    member_id: str | None = None
    evaluation: RuleEvaluation | None = None
    for_rule_ids: list[str] = dataclasses.field(default_factory=list)
    scope_units: list[ScopeUnit | None] = dataclasses.field(default_factory=list)
    apply_track_ids: list[str] = dataclasses.field(default_factory=list)

    @property
    def key(self) -> tuple[str, str | None, str | None, str | None]:
        rule_id = self.evaluation.rule_id if self.kind == "SELF_CHECK" and self.evaluation else None
        return (self.kind, self.field, self.member_id, rule_id)

    def merge(self, other: _Ask) -> None:
        self.for_rule_ids = list(dict.fromkeys(self.for_rule_ids + other.for_rule_ids))
        self.scope_units += other.scope_units
        self.apply_track_ids = list(dict.fromkeys(self.apply_track_ids + other.apply_track_ids))

    def build(self, order: int) -> dict:
        """칸의 순위 묶음은 쓰이는 묶음 중 가장 높은 순위다. 공통 조건에도 쓰이면 비운다."""
        units = self.scope_units
        top = None
        if units and None not in units:
            top = min(units, key=lambda u: u.value if isinstance(u.value, int) else 1 << 30)
        data: dict = {
            "order": order,
            "purpose": self.purpose,
            "kind": self.kind,
            "field": self.field,
            "member_id": self.member_id,
            "for_rule_ids": self.for_rule_ids,
            "scope_unit": ContractScopeUnit(**top.model_dump(mode="json")) if top else None,
        }
        if self.kind == "SELF_CHECK" and self.evaluation is not None:
            rule = self.evaluation.rule
            data |= {
                "rule_id": rule.rule_id,
                "question": rule.self_check_question,
                "answer_type": rule.self_check_answer_type,
                "options": rule.self_check_options,
            }
        return data


@dataclass
class TrackAsks:
    """경로 하나의 물을 칸(순서대로). 공고 단위로 합칠 때 다시 쓴다."""

    apply_track_id: str
    identification: Identification
    asks: list[_Ask]

    def build(self) -> list[AskField]:
        return [AskField(**a.build(n)) for n, a in enumerate(self.asks, start=1)]


def list_track_asks(
    apply_track_id: str,
    identification: Identification,
    track: TrackResult,
    points_evaluations: list[RuleEvaluation] | None = None,
) -> TrackAsks:
    """`points_evaluations`는 미확정 가점 항목의 입력 필요 규칙이다(`points.py`)."""
    asks: list[_Ask] = []
    if identification.id_status == "NEED_USER_INFO":
        for label in identification.missing_fields:
            asks.append(_build_field_ask("TRACK_ID", label, None, apply_track_id))
    asked: list[tuple[RuleEvaluation, ScopeUnit | None, AskPurpose]] = [
        (e, u, "ELIGIBILITY" if u is None else "RANK") for e, u in _list_asked_evaluations(track)
    ]
    asked += [
        (e, e.rule.scope_unit, "POINTS")
        for e in sorted(points_evaluations or [], key=lambda e: e.rule.source_order)
    ]
    for evaluation, unit, purpose in asked:
        if evaluation.rule.method == JudgmentMethod.SELF_CHECK:
            ask = _Ask(purpose, "SELF_CHECK", evaluation=evaluation)
            ask.for_rule_ids, ask.scope_units = [evaluation.rule_id], [unit]
            ask.apply_track_ids = [apply_track_id]
            asks.append(ask)
            continue
        for label in evaluation.missing_fields:
            asks.append(_build_field_ask(purpose, label, evaluation, apply_track_id, unit))
    return TrackAsks(apply_track_id, identification, _merge_asks(asks))


def _list_asked_evaluations(
    track: TrackResult,
) -> list[tuple[RuleEvaluation, ScopeUnit | None]]:
    """물을 조건과 그 조건의 순위 묶음(공통 조건은 None)을 단계·순위·원문 순서로."""
    groups = list(track.groups) or [track.best]
    if track.result == "ELIGIBLE" and track.groups:
        # 지원 가능한 묶음보다 낮은 순위는 물어도 결과가 바뀌지 않는다
        groups = groups[: groups.index(track.best)]
    picked: dict[str, tuple[RuleEvaluation, ScopeUnit | None]] = {}
    for group in groups:
        if group.result == "INELIGIBLE":
            continue
        for item in group.items:
            if item.result != "NEEDS_INPUT":
                continue
            for e in item.evaluations:
                picked.setdefault(e.rule_id, (e, e.rule.scope_unit))
    return sorted(
        picked.values(),
        key=lambda x: (
            x[1] is not None,
            x[1].value if x[1] is not None and isinstance(x[1].value, int) else 0,
            x[0].rule.source_order,
        ),
    )


def _build_field_ask(
    purpose: AskPurpose,
    label: str,
    evaluation: RuleEvaluation | None,
    apply_track_id: str,
    unit: ScopeUnit | None = None,
) -> _Ask:
    """빠진 칸 이름 → 칸. 세대원은 `M1.monthly_income` 꼴이다(182 README). 배우자는 본인 칸
    (`spouse_monthly_income`)으로 온다(-414 D3)."""
    member_id, _, name = label.rpartition(".")
    if member_id:
        ask = _Ask(purpose, "MEMBER_FIELD", name, member_id)
    elif label in _SELECTED_KEYS:
        ask = _Ask(purpose, "SELECTED", label)
    else:
        ask = _Ask(purpose, "FIELD", label)
    ask.evaluation = evaluation
    ask.for_rule_ids = [evaluation.rule_id] if evaluation else []
    ask.scope_units = [unit]
    ask.apply_track_ids = [apply_track_id]
    return ask


def _merge_asks(asks: list[_Ask]) -> list[_Ask]:
    """같은 칸은 처음 나온 자리에 한 번만 두고 근거 규칙·경로를 합친다. 가점 칸(④)은 앞 단계 칸에
    합치지 않고 뺀다. 자격·순위 칸의 근거 규칙에 가점 규칙이 섞이지 않게 하려는 것이다."""
    merged: dict[tuple, _Ask] = {}
    for ask in asks:
        if ask.key in merged:
            if ask.purpose == "POINTS" and merged[ask.key].purpose != "POINTS":
                continue
            merged[ask.key].merge(ask)
        else:
            merged[ask.key] = replace(
                ask,
                for_rule_ids=list(ask.for_rule_ids),
                scope_units=list(ask.scope_units),
                apply_track_ids=list(ask.apply_track_ids),
            )
    return list(merged.values())


def list_notice_fields_to_ask(
    tracks: list[TrackAsks], my_apply_track_id: str | None
) -> list[NoticeAskField]:
    """공고 단위 합친 물을 칸(D24). 내 신청 경로가 있으면 그 경로 칸만. 없으면 식별이 MATCH·
    NEED_USER_INFO인 경로의 칸을 단계(①~③)마다, 같은 단계 안은 경로 순서대로 합친다."""
    if my_apply_track_id is not None:
        chosen = [t for t in tracks if t.apply_track_id == my_apply_track_id]
    else:
        chosen = [t for t in tracks if t.identification.id_status in ("MATCH", "NEED_USER_INFO")]
    ordered = [a for phase in _PHASES for t in chosen for a in t.asks if a.purpose == phase]
    merged = _merge_asks(ordered)
    return [
        NoticeAskField(**a.build(n), apply_track_ids=a.apply_track_ids)
        for n, a in enumerate(merged, start=1)
    ]

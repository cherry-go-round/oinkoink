"""서류 선별: 신청 구분마다 공고 서류요건이 나에게 필요한지(-385, 계약 `Documents`·`DocItem`).

조건(`required_if`)을 조건식 해석기로 계산해 필요·불필요·확인 필요로 나누고, 지금 서류 단계와
다음 단계를 정한다. 받으려는 배점 항목(`points_selected`)은 사용자가 고르지 않고 같은 판정의
가점 결과로 읽는다(11/03). 점수를 받는 항목이면 받으려는 것, 모르면 모름이다. 「세대원 각각」
서류는 세대범위 구성원마다 한 줄로 펼친다. 서류는 신청 가능 여부를 바꾸지 않으므로 빠진 칸을
물을 칸에 넣지 않는다(D15).
"""

from __future__ import annotations

from collections.abc import Callable
from dataclasses import replace
from typing import get_args

from oinkoink_ai.judgment.combine import TrackResult
from oinkoink_ai.judgment.context import JudgmentContext, Subject
from oinkoink_ai.judgment.contract import DocItem, DocStage, Documents, Points
from oinkoink_ai.judgment.evaluate import evaluate_expr, uses_points_selected
from oinkoink_ai.judgment.household import list_scope_members
from oinkoink_ai.judgment.values import Known, Missing, Unjudgeable, Value
from oinkoink_ai.schema.codes import JudgmentMethod, ValidationStatus
from oinkoink_ai.schema.models import DocRequirement

STAGE_ORDER: tuple[DocStage, ...] = get_args(DocStage)
_REQUIRED, _NOT_REQUIRED, _CHECK_NEEDED = "REQUIRED", "NOT_REQUIRED", "CHECK_NEEDED"


def build_documents(
    ctx: JudgmentContext, apply_track_id: str, track: TrackResult, points: Points | None
) -> Documents | None:
    """지원 불가 신청 구분이나 서류가 없는 신청 구분은 비운다(-385 열린 질문 5)."""
    docs = [d for d in ctx.extraction.doc_requirement if d.apply_track_id in (None, apply_track_id)]
    if track.result == "INELIGIBLE" or not docs:
        return None
    stages = [s for s in STAGE_ORDER if any(d.doc_stage == s for d in docs)]
    submitted = set(ctx.request.submitted_doc_stages)
    stage = next((s for s in stages if s not in submitted), stages[-1])
    later = stages[stages.index(stage) + 1 :]
    judge = _DocJudge(replace(ctx, points_selected_resolver=_find_points_selected(points)), docs)
    items = [
        item.model_copy(update={"preview": doc.doc_stage != stage})
        for doc in docs
        if STAGE_ORDER.index(doc.doc_stage) >= STAGE_ORDER.index(stage)
        for item in judge.list_items(doc.doc_requirement_id)
    ]
    return Documents(stage=stage, next_stage=later[0] if later else None, items=items)


def _find_points_selected(points: Points | None) -> Callable[[str], Value]:
    """배점 항목 코드 → 받으려는지. 점수 받음 → 예, 해당 없음·이 신청 구분에 없는 항목 → 아니오,
    모름 → 빠진 칸(없으면 그 대표 사유로 판정 불가)."""
    items = {i.item_code: i for i in points.items} if points is not None else {}

    def find(code: str) -> Value:
        item = items.get(code)
        if item is None or item.state == "NOT_MET":
            return Known(False)
        if item.state == "SCORED":
            return Known(True)
        if item.missing_fields:
            return Missing(tuple(item.missing_fields))
        return Unjudgeable(item.main_reason or "UNSUPPORTED")

    return find


class _DocJudge:
    """서류 결정을 한 번씩만 계산한다. `doc_state`가 다른 서류를 읽으면 그 서류를 먼저 계산하고,
    돌고 도는 참조에 걸린 서류는 모두 판정 불가(확인 필요)다."""

    def __init__(self, ctx: JudgmentContext, docs: list[DocRequirement]):
        self.docs = {d.doc_requirement_id: d for d in docs}
        self.ctx = replace(ctx, doc_state_resolver=self.find_doc_state)
        self.items: dict[str, list[DocItem]] = {}
        self.visiting: list[str] = []
        self.cyclic: set[str] = set()

    def list_items(self, doc_id: str) -> list[DocItem]:
        if doc_id not in self.items:
            self.visiting.append(doc_id)
            items = self._build_items(self.docs[doc_id])
            self.visiting.pop()
            if doc_id in self.cyclic:
                items = [
                    item.model_copy(
                        update={
                            "decision": _CHECK_NEEDED,
                            "reason": "EXPR_ERROR",
                            "missing_fields": [],
                        }
                    )
                    for item in items
                ]
            self.items[doc_id] = items
        return self.items[doc_id]

    def find_doc_state(self, doc_id: str) -> Value:
        """`doc_state`: 그 서류의 결정. 세대원마다 펼친 서류는 한 줄이라도 필요하면 필요다."""
        if doc_id in self.visiting:
            # 참조가 돌아왔으면 그 고리에 든 서류 모두 판정 불가다
            self.cyclic.update(self.visiting[self.visiting.index(doc_id) :])
            return Unjudgeable("UNSUPPORTED")
        if doc_id not in self.docs:
            return Unjudgeable("UNSUPPORTED")
        decisions = {item.decision for item in self.list_items(doc_id)}
        for decision in (_REQUIRED, _CHECK_NEEDED):
            if decision in decisions:
                return Known(decision)
        return Known(_NOT_REQUIRED)

    def _build_items(self, doc: DocRequirement) -> list[DocItem]:
        """대상 세대원 펼치기(-385 열린 질문 2): 세대범위와 「세대원 각각」이 둘 다 있을 때만."""
        if doc.household_scope_id is None or doc.per_member is None:
            return [_decide(self.ctx, doc, None)]
        members = list_scope_members(self.ctx, doc.household_scope_id)
        if isinstance(members, Unjudgeable):
            return [_build_item(doc, None, _CHECK_NEEDED, "EXPR_ERROR")]
        items = [_decide(self.ctx.with_member(s), doc, s) for s in members.included]
        for subject, uncertainty in members.uncertain:
            fields = list(uncertainty.fields) if isinstance(uncertainty, Missing) else []
            items.append(_build_item(doc, subject, _CHECK_NEEDED, "INFO_MISSING", fields))
        return items


def _decide(ctx: JudgmentContext, doc: DocRequirement, subject: Subject | None) -> DocItem:
    """서류 한 줄의 결정(-385 설계 1절 표)."""
    if (
        doc.validation_status == ValidationStatus.UNRESOLVED
        or doc.method == JudgmentMethod.UNSUPPORTED
    ):
        return _build_item(doc, subject, _CHECK_NEEDED, "EXPR_ERROR")
    if doc.method == JudgmentMethod.SELF_CHECK:
        return _build_item(doc, subject, _CHECK_NEEDED, "SELF_CHECK")
    if doc.exception is not None and evaluate_expr(doc.exception, ctx).result == "MET":
        return _build_item(doc, subject, _NOT_REQUIRED)
    if doc.condition is None:
        return _build_item(doc, subject, _REQUIRED)
    outcome = evaluate_expr(doc.condition, ctx)
    match outcome.result:
        case "MET":
            return _build_item(doc, subject, _REQUIRED)
        case "NOT_MET" | "NOT_APPLICABLE":
            reason = "POINTS_NOT_SELECTED" if uses_points_selected(doc.condition) else None
            return _build_item(doc, subject, _NOT_REQUIRED, reason)
        case "NEEDS_INPUT":
            fields = list(outcome.missing_fields)
            return _build_item(doc, subject, _CHECK_NEEDED, "INFO_MISSING", fields)
    # 사용자 「모름」과 앱에 없는 세대원(-662)은 사람 정보가 모자란 것이다. 식 오류가 아니다
    if {"USER_UNKNOWN", "MEMBER_UNLISTED"} & set(outcome.reasons):
        return _build_item(doc, subject, _CHECK_NEEDED, "INFO_MISSING")
    return _build_item(doc, subject, _CHECK_NEEDED, "EXPR_ERROR")


def _build_item(
    doc: DocRequirement,
    subject: Subject | None,
    decision: str,
    reason: str | None = None,
    missing_fields: list[str] | None = None,
) -> DocItem:
    return DocItem.model_validate(
        {
            "doc_requirement_id": doc.doc_requirement_id,
            "member_id": subject.member_id if subject is not None else None,
            "decision": decision,
            "reason": reason,
            "missing_fields": missing_fields or [],
        }
    )

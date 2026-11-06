"""일정·서류 단계 → 공고 절차 유형 `schedule_pattern`(493). LLM 없이 추출 결과로 정한다.

BE 중복신청 대조(188 `MultipleApplicationRule`)가 이 값을 읽는다. 비어 있으면 「신청할 때 서류를
내는」 공고에서 신청 완료를 서류 제출로 보지 못한다. 위에서부터 차례로 본다.

1. 물색형(SEARCH)은 비운다. BE 신청 흐름도 따로 다룬다.
2. 서류제출 대상 발표가 있거나 서류 제출이 당첨 발표보다 앞이면 DOCS_FIRST,
   서류 제출이 당첨 발표보다 뒤면 WIN_FIRST. BE 신청 흐름(`ApplicationFlowRule`)과 같은 비교다.
3. 서류 제출 일정이 없고 서류가 모두 신청·계약 단계면 DOCS_AT_APPLY.
   본문이 「서류제출 대상자」를 말하면 인터넷 신청은 서류를 나중에 내므로 정하지 않는다(김제·익산).
4. 그 밖에는 비우고 이유를 표시한다.
"""

from __future__ import annotations

import re
from collections.abc import Sequence
from dataclasses import dataclass, field
from datetime import date, datetime

from oinkoink_ai.schema.codes import (
    DateStatus,
    DocStage,
    ScheduleEvent,
    SchedulePattern,
    SupplyFrame,
)
from oinkoink_ai.schema.models import DocRequirement, ScheduleItem

_DOC_TARGET = re.compile(r"서류\s*제출\s*대상\s*자")
_APPLY_STAGES = {DocStage.APPLY, DocStage.CONTRACT}


@dataclass
class SchedulePatternResult:
    schedule_pattern: SchedulePattern | None
    marks: list[str] = field(default_factory=list)


def build_schedule_pattern(
    supply_frame: SupplyFrame,
    schedule_items: Sequence[ScheduleItem],
    doc_requirements: Sequence[DocRequirement],
    clause_texts: Sequence[str],
) -> SchedulePatternResult:
    """공고 절차 유형을 정한다. 못 정하면 None과 이유 표시."""
    if supply_frame == SupplyFrame.SEARCH:
        return SchedulePatternResult(None)
    events = {item.event for item in schedule_items}
    order = _compare_submit_and_winner(schedule_items)
    if ScheduleEvent.DOC_TARGET_ANNOUNCE in events or order == "before":
        return SchedulePatternResult(SchedulePattern.DOCS_FIRST)
    if order == "after":
        return SchedulePatternResult(SchedulePattern.WIN_FIRST)
    stages = {doc.doc_stage for doc in doc_requirements}
    docs_at_apply = DocStage.APPLY in stages and stages <= _APPLY_STAGES
    if ScheduleEvent.DOC_SUBMIT not in events and docs_at_apply:
        if any(_DOC_TARGET.search(text) for text in clause_texts):
            return SchedulePatternResult(
                None, ["P6b 절차 유형 모름: 신청 방법마다 서류 시점이 다름"]
            )
        return SchedulePatternResult(SchedulePattern.DOCS_AT_APPLY)
    return SchedulePatternResult(None, ["P6b 절차 유형 모름: 일정·서류 단계로 정할 수 없음"])


def _compare_submit_and_winner(items: Sequence[ScheduleItem]) -> str | None:
    """첫 서류 제출과 첫 당첨 발표의 순서. 둘 다 확정 날짜면 날짜로, 아니면 공고 기재 순서로."""
    submit = _find_first(items, ScheduleEvent.DOC_SUBMIT)
    winner = _find_first(items, ScheduleEvent.WINNER_ANNOUNCE)
    if submit is None or winner is None:
        return None
    submit_day, winner_day = _find_fixed_day(submit), _find_fixed_day(winner)
    if submit_day is not None and winner_day is not None:
        return "before" if submit_day < winner_day else "after"
    return "before" if submit.source_order < winner.source_order else "after"


def _find_first(items: Sequence[ScheduleItem], event: ScheduleEvent) -> ScheduleItem | None:
    found = [item for item in items if item.event == event]
    return min(found, key=lambda item: item.source_order) if found else None


def _find_fixed_day(item: ScheduleItem) -> date | None:
    if item.date_status != DateStatus.FIXED or item.starts_at is None:
        return None
    value = item.starts_at
    return value.date() if isinstance(value, datetime) else value

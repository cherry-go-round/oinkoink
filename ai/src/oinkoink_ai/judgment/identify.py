"""1단계 경로 식별: 신청 경로의 유형 구분 조건(`type_condition`)으로 해당 여부를 고른다(D22).

식별 결과는 판정 범위를 줄이지 않는다. 모든 경로를 끝까지 판정하고(D22·D30), 식별 결과는
물을 칸(D15 ①·D24)과 공고 대표 동점 고르기(D23)에만 쓴다.
"""

from __future__ import annotations

from oinkoink_ai.judgment.context import JudgmentContext
from oinkoink_ai.judgment.contract import Identification, IdStatus
from oinkoink_ai.judgment.display import build_track_display
from oinkoink_ai.judgment.evaluate import evaluate_expr, list_used_fields
from oinkoink_ai.schema.models import ApplyTrack

_ID_STATUS: dict[str, IdStatus] = {
    "MET": "MATCH",
    "NOT_APPLICABLE": "MATCH",
    "NOT_MET": "NO_MATCH",
    "NEEDS_INPUT": "NEED_USER_INFO",
    "NEEDS_REVIEW": "NEED_NOTICE_CHECK",
}


def identify_track(ctx: JudgmentContext, track: ApplyTrack) -> Identification:
    """유형 구분 조건이 비었으면 경로가 1개일 때 MATCH, 여럿이면 추출 실패로 보고
    NEED_NOTICE_CHECK. 근거 조항은 경로의 조항이다(D31)."""
    evidence = list(track.evidence_clause_ids)
    if track.type_condition is None:
        alone = len(ctx.extraction.apply_track) == 1
        status: IdStatus = "MATCH" if alone else "NEED_NOTICE_CHECK"
        return Identification(id_status=status, evidence_clause_ids=evidence)
    outcome = evaluate_expr(track.type_condition, ctx)
    status = _ID_STATUS[outcome.result]
    return Identification(
        id_status=status,
        used_fields=list_used_fields(track.type_condition),
        missing_fields=list(outcome.missing_fields) if status == "NEED_USER_INFO" else [],
        evidence_clause_ids=evidence,
        display=build_track_display(track, ctx),
    )

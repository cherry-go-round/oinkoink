"""판정 엔진 진입점 `judge(NoticeBundle, DetailRequest) -> DetailResponse`(설계 4절 engine.py).

공고의 모든 신청 경로마다 1 경로 식별 → 2 조건 계산 → 3·4 순위 묶음·경로 결과·예상 순위 →
5 가점(-275) → 6 물을 칸을 돌고, 7 공고 대표를 한 번 고른다. 내 신청 경로는 판정 범위를 줄이지
않는다(D22·D30). 그 앞에서 0단계 걸러내기(`gate.py`, -273)를 거친다. 서류 선별(-385)·적용 대상
조건(-386)은 아직 없다. 엔진은 DB·네트워크·시계에 닿지 않는다.

묶음 요청은 API 층이 공고마다 `create_detail_request` → `judge` → `build_batch_item`으로 돌린다.
공고 하나의 예외를 그 공고만 ERROR로 바꾸고 시간 상한에서 멈추는 일이 API 층 몫이라서다.
"""

from __future__ import annotations

from dataclasses import dataclass

from oinkoink_ai.judgment.ask import TrackAsks, list_notice_fields_to_ask, list_track_asks
from oinkoink_ai.judgment.bundle import NoticeBundle
from oinkoink_ai.judgment.combine import (
    TrackResult,
    evaluate_track_result,
    list_decisive_rule_ids,
    list_track_recruit_unit_ids,
    pick_best_track_id,
)
from oinkoink_ai.judgment.context import JudgmentContext
from oinkoink_ai.judgment.contract import (
    BaseDate,
    BatchItem,
    BatchRequest,
    DetailRequest,
    DetailResponse,
    Judged,
    NoticeContext,
    NoticeResult,
    ScopeUnit,
    ScopeUnitResult,
    Track,
    TrackSummary,
    UnitResult,
)
from oinkoink_ai.judgment.display import build_condition
from oinkoink_ai.judgment.evaluate import RuleEvaluation, evaluate_track_rules
from oinkoink_ai.judgment.gate import find_gate_response
from oinkoink_ai.judgment.identify import identify_track
from oinkoink_ai.judgment.operands import to_date
from oinkoink_ai.judgment.points import build_points
from oinkoink_ai.judgment.rank import build_rank
from oinkoink_ai.schema.expr import ConstOperand, ContextOperand, NoticeOperand
from oinkoink_ai.schema.models import ApplyTrack
from oinkoink_ai.schema.models import ScopeUnit as SchemaScopeUnit

# 같은 입력에 결과가 바뀌는 수정이면 올린다. Java 재사용 조건과 판정 기록에 쓰인다(-270 4절)
ENGINE_VERSION = "0.2.0"


@dataclass(frozen=True)
class _TrackJudgment:
    track: Track
    result: TrackResult
    asks: TrackAsks
    evaluations: list[RuleEvaluation]


def judge(bundle: NoticeBundle, request: DetailRequest) -> DetailResponse:
    gated = find_gate_response(bundle, request, ENGINE_VERSION)
    if gated is not None:
        return gated
    extraction = bundle.extraction
    if extraction is None:
        raise ValueError(f"{bundle.head.notice_version_id}: 아는 스키마 버전인데 추출 결과가 없다")
    ctx = JudgmentContext.create(extraction, request)
    track_ids = [t.apply_track_id for t in extraction.apply_track]
    # 이 공고 버전에 없는 경로 id면 지정 없음으로 계산한다(D30)
    my_track_id = request.my_apply_track_id if request.my_apply_track_id in track_ids else None

    judgments = [_judge_track(ctx, t) for t in extraction.apply_track]
    best_id = pick_best_track_id(
        [
            (j.track.apply_track_id, j.track.result, j.track.identification.id_status == "MATCH")
            for j in judgments
        ],
        my_track_id,
    )
    counted_track = next(
        j.track for j in judgments if j.track.apply_track_id == (my_track_id or best_id)
    )
    best = next(j.track for j in judgments if j.track.apply_track_id == best_id)
    notice = NoticeResult(
        result=best.result,
        eligible_count=sum(u.result == "ELIGIBLE" for u in counted_track.units),
        total_count=len(counted_track.units),
        best_apply_track_id=best_id,
    )
    return DetailResponse(
        status="JUDGED",
        judged=_build_judged(ctx, [e for j in judgments for e in j.evaluations]),
        notice=notice,
        tracks=[j.track for j in judgments],
        fields_to_ask=list_notice_fields_to_ask([j.asks for j in judgments], my_track_id),
    )


def create_detail_request(request: BatchRequest, item: NoticeContext) -> DetailRequest:
    """묶음 요청의 공고 하나를 상세 요청으로 바꾼다. 사람 정보는 묶음에 한 번만 실려 온다."""
    return DetailRequest(
        **item.model_dump(),
        request_id=request.request_id,
        judge_date=request.judge_date,
        person=request.person,
    )


def build_batch_item(notice_version_id: str, response: DetailResponse) -> BatchItem:
    """상세 응답을 목록·홈용 요약으로 줄인다(183: 공고 대표 결과·n/m·경로별 결과만)."""
    return BatchItem(
        notice_version_id=notice_version_id,
        status=response.status,
        judged=response.judged,
        notice=response.notice,
        tracks_summary=[
            TrackSummary(
                apply_track_id=t.apply_track_id,
                result=t.result,
                best_scope_unit=t.best_scope_unit,
                id_status=t.identification.id_status,
            )
            for t in response.tracks
        ],
    )


def _judge_track(ctx: JudgmentContext, apply_track: ApplyTrack) -> _TrackJudgment:
    track_id = apply_track.apply_track_id
    identification = identify_track(ctx, apply_track)
    evaluations = evaluate_track_rules(ctx, track_id)
    result = evaluate_track_result(evaluations)
    selection_methods = [m for m in ctx.extraction.selection_method if m.apply_track_id == track_id]
    rank = build_rank(result, evaluations, selection_methods)
    points = build_points(ctx, track_id, result, rank, selection_methods)
    asks = list_track_asks(track_id, identification, result, points.undetermined)
    best_unit = result.best_scope_unit
    track = Track(
        apply_track_id=track_id,
        identification=identification,
        result=result.result,
        best_scope_unit=_to_contract_unit(best_unit),
        main_reason=result.best.main_reason,
        decisive_rule_ids=list_decisive_rule_ids(result),
        scope_units=[
            ScopeUnitResult(
                scope_unit=_to_contract_unit(g.scope_unit),
                result=g.result,
                main_reason=g.main_reason,
            )
            for g in result.groups
        ],
        # 1차는 모집단위별 규칙(unit_attr)이 없어 모집단위 결과 = 경로 결과(D20)
        units=[
            UnitResult(recruit_unit_id=u, result=result.result)
            for u in list_track_recruit_unit_ids(ctx.extraction, track_id)
        ],
        conditions=[build_condition(e, ctx) for e in evaluations],
        fields_to_ask=asks.build(),
        rank=rank,
        points=points.points,
    )
    # 판정 기준일(EVD-04)에는 가점 규칙의 기준일도 든다
    return _TrackJudgment(track, result, asks, evaluations + points.evaluations)


def _to_contract_unit(unit: SchemaScopeUnit | None) -> ScopeUnit | None:
    return None if unit is None else ScopeUnit(**unit.model_dump(mode="json"))


def _build_judged(ctx: JudgmentContext, evaluations: list[RuleEvaluation]) -> Judged:
    """판정 기준(EVD-04). 기준일은 평가한 규칙들의 기준일 종류·날짜를 중복 없이 모은다(D7)."""
    notice_version = ctx.notice_version
    base_dates: list[BaseDate] = []
    for e in evaluations:
        match e.rule.base_date:
            case NoticeOperand():
                found = BaseDate(kind="NOTICE_DATE", date=notice_version.notice_date)
            case ContextOperand():
                found = BaseDate(kind="APPLY_DATE", date=ctx.judge_date)
            case ConstOperand(const=value) if (day := to_date(value)) is not None:
                found = BaseDate(kind="FIXED", date=day)
            case _:
                continue
        if found not in base_dates:
            base_dates.append(found)
    return Judged(
        notice_version_id=notice_version.notice_version_id,
        rule_revision=notice_version.rule_revision,
        schema_version=notice_version.schema_version,
        engine_version=ENGINE_VERSION,
        judge_date=ctx.judge_date,
        profile_version=ctx.request.person.profile_version,
        uses_apply_date=any(b.kind == "APPLY_DATE" for b in base_dates),
        base_dates=base_dates,
    )

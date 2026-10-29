"""판정 엔진 진입점 `judge(NoticeBundle, DetailRequest) -> DetailResponse`(설계 4절 engine.py).

공고의 모든 신청 경로마다 1 경로 식별 → 2 조건 계산 → 3·4 순위 묶음·경로 결과·예상 순위 →
6 물을 칸을 돌고, 7 공고 대표를 한 번 고른다. 내 신청 경로는 판정 범위를 줄이지 않는다(D22·D30).
0단계 걸러내기(-273)와 5단계 가점(-275)은 아직 없다. 엔진은 DB·네트워크·시계에 닿지 않는다.
"""

from __future__ import annotations

from dataclasses import dataclass

from oinkoink_ai.judgment.ask import TrackAsks, list_notice_fields_to_ask, list_track_asks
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
    DetailRequest,
    DetailResponse,
    Judged,
    NoticeResult,
    ScopeUnit,
    ScopeUnitResult,
    Track,
    UnitResult,
)
from oinkoink_ai.judgment.display import build_condition
from oinkoink_ai.judgment.evaluate import RuleEvaluation, evaluate_track_rules
from oinkoink_ai.judgment.identify import identify_track
from oinkoink_ai.judgment.operands import to_date
from oinkoink_ai.judgment.rank import build_rank
from oinkoink_ai.schema import ExtractionResult
from oinkoink_ai.schema.expr import ConstOperand, ContextOperand, NoticeOperand
from oinkoink_ai.schema.models import ApplyTrack
from oinkoink_ai.schema.models import ScopeUnit as SchemaScopeUnit

# 같은 입력에 결과가 바뀌는 수정이면 올린다. Java 재사용 조건과 판정 기록에 쓰인다(-270 4절)
ENGINE_VERSION = "0.1.0"


@dataclass(frozen=True)
class NoticeBundle:
    """판정에 쓰는 공고 한 버전. 지금은 테스트가 샘플 JSON으로, 나중에 DB 로더(-276)가 만든다.

    `judgment_enabled`(매핑표)와 `has_published_revision`(공개된 규칙 차수)은 0단계 걸러내기
    (-273)가 읽는다. 이 엔진은 담아 두기만 한다.
    """

    extraction: ExtractionResult
    judgment_enabled: bool = True
    has_published_revision: bool = True


@dataclass(frozen=True)
class _TrackJudgment:
    track: Track
    result: TrackResult
    asks: TrackAsks
    evaluations: list[RuleEvaluation]


def judge(bundle: NoticeBundle, request: DetailRequest) -> DetailResponse:
    extraction = bundle.extraction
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


def _judge_track(ctx: JudgmentContext, apply_track: ApplyTrack) -> _TrackJudgment:
    track_id = apply_track.apply_track_id
    identification = identify_track(ctx, apply_track)
    evaluations = evaluate_track_rules(ctx, track_id)
    result = evaluate_track_result(evaluations)
    asks = list_track_asks(track_id, identification, result)
    selection_methods = [m for m in ctx.extraction.selection_method if m.apply_track_id == track_id]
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
        rank=build_rank(result, evaluations, selection_methods),
    )
    return _TrackJudgment(track, result, asks, evaluations)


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

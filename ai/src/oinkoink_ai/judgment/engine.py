"""판정 엔진 진입점 `judge(NoticeBundle, DetailRequest) -> DetailResponse`(설계 4절 engine.py).

공고의 모든 신청 경로마다 1 경로 식별 → 2 조건 계산 → 3·4 순위 묶음·경로 결과·예상 순위 →
5 가점(-275)·서류 선별(-385) → 6 물을 칸을 돌고, 7 공고 대표와 적용 대상 조건(-386)을 한 번
고른다. 모집단위 칸(`unit_attr`)을 읽는 규칙이 있는 경로는 모집단위마다 다시 계산한다(-386,
D20). 내 신청 경로는 판정 범위를 줄이지 않는다(D22·D30). 그 앞에서 0단계 걸러내기(`gate.py`,
-273)를 거친다. 엔진은 DB·네트워크·시계에 닿지 않는다.

묶음 요청은 API 층이 공고마다 `create_detail_request` → `judge` → `build_batch_item`으로 돌린다.
공고 하나의 예외를 그 공고만 ERROR로 바꾸고 시간 상한에서 멈추는 일이 API 층 몫이라서다.
"""

from __future__ import annotations

from dataclasses import dataclass

from oinkoink_ai.judgment.applies import list_applies
from oinkoink_ai.judgment.ask import TrackAsks, list_notice_fields_to_ask, list_track_asks
from oinkoink_ai.judgment.bundle import NoticeBundle
from oinkoink_ai.judgment.combine import (
    RESULT_ORDER,
    TrackResult,
    evaluate_track_result,
    list_decisive_rule_ids,
    list_track_house_allocations,
    list_track_recruit_unit_ids,
    merge_track_results,
    pick_best_track_id,
    rank_order,
)
from oinkoink_ai.judgment.context import JudgmentContext, apply_notice_answers
from oinkoink_ai.judgment.contract import (
    BaseDate,
    BatchItem,
    BatchRequest,
    CheckColumn,
    CheckGuide,
    DetailRequest,
    DetailResponse,
    Judged,
    NoticeContext,
    NoticeResult,
    OverallResult,
    ScopeUnit,
    ScopeUnitResult,
    Track,
    TrackSummary,
    UnitResult,
)
from oinkoink_ai.judgment.display import build_condition
from oinkoink_ai.judgment.documents import build_documents
from oinkoink_ai.judgment.evaluate import (
    RuleEvaluation,
    evaluate_track_rules,
    list_track_rules,
    uses_house_type,
    uses_unit_attr,
)
from oinkoink_ai.judgment.gate import find_gate_response
from oinkoink_ai.judgment.gated import apply_gated_fields
from oinkoink_ai.judgment.identify import identify_track
from oinkoink_ai.judgment.operands import to_date
from oinkoink_ai.judgment.points import build_points
from oinkoink_ai.judgment.rank import build_rank
from oinkoink_ai.schema.expr import ConstOperand, ContextOperand, NoticeOperand
from oinkoink_ai.schema.models import ApplyTrack
from oinkoink_ai.schema.models import ScopeUnit as SchemaScopeUnit

# 같은 입력에 결과가 바뀌는 수정이면 올린다. Java 재사용 조건과 판정 기록에 쓰인다(-270 4절)
# 678: 가점·감점·금지 효과 조건의 all은 해당 없음이 이겨 켜지지 않음(계약한 적 없으면 감점 없음)
# 461: 옛 칸 이름 규칙 변환을 지움(옛 이름 공개 차수는 서비스에서 내린 QA 공고뿐)
# 862: 카탈로그 노출 조건이 거짓이고 답이 없는 본인 칸을 해당 없음으로 읽음(BE가 묻지 않는 칸)
ENGINE_VERSION = "0.8.5"


@dataclass(frozen=True)
class _UnitJudgment:
    """모집단위 하나로 계산한 경로(-386). 모집단위 없이 계산하면 recruit_unit_id가 None이다."""

    recruit_unit_id: str | None
    ctx: JudgmentContext
    evaluations: list[RuleEvaluation]
    result: TrackResult
    # 공급 배정마다 계산했으면 그 주택형(667)
    house_type: str | None = None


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
    if bundle.extraction is None:
        raise ValueError(f"{bundle.head.notice_version_id}: 아는 스키마 버전인데 추출 결과가 없다")
    # 옛 칸 이름 규칙은 번들을 만들 때 카탈로그 이름으로 바꿔 둔다(-414 D1, -364). 요청은 카탈로그
    # 이름만 온다(-402)
    extraction = bundle.extraction
    # 이 공고의 공고 전용 답을 사람 스냅샷 위에 덮어 읽는다(-392 D3). 상세·묶음 모두 이 길이다.
    # 노출 조건이 거짓인 본인 칸은 BE가 묻지 않으므로 해당 없음으로 읽는다(-862)
    ctx = JudgmentContext.create(extraction, apply_gated_fields(apply_notice_answers(request)))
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
    ranks = {j.track.apply_track_id: j.track.rank for j in judgments}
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
        applies=list_applies(ctx, ranks, counted_track.apply_track_id),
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
    unit_ids = list_track_recruit_unit_ids(ctx.extraction, track_id)
    unit_judgments = _judge_units(ctx, track_id, unit_ids)
    picked = _pick_unit(ctx, unit_judgments)
    # 조건·순위·가점·물을 칸은 고른 모집단위(없으면 최선 모집단위)로 계산한 것이다
    ctx, evaluations, result = picked.ctx, picked.evaluations, picked.result
    if picked.house_type is not None:
        # 순위 묶음은 주택형 중 가장 좋은 결과로 모은다(667)
        result = merge_track_results(result, [j.result for j in unit_judgments if j is not picked])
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
        units=_list_unit_results(unit_judgments, unit_ids, result),
        conditions=[build_condition(e, ctx) for e in evaluations],
        fields_to_ask=asks.build(),
        rank=rank,
        points=points.points,
        documents=build_documents(ctx, track_id, result, points.points),
        check_guides=_build_check_guides(evaluations),
    )
    # 판정 기준일(EVD-04)에는 가점 규칙의 기준일도 든다
    return _TrackJudgment(track, result, asks, evaluations + points.evaluations)


def _judge_units(ctx: JudgmentContext, track_id: str, unit_ids: list[str]) -> list[_UnitJudgment]:
    """모집단위 칸(`unit_attr`)을 읽는 규칙이 있으면 모집단위마다, 없으면 한 번만 계산한다(D20).
    모집단위가 없는 경로는 모집단위 없이 계산한다(그 규칙은 판정 불가)."""
    rules = list_track_rules(ctx, track_id)
    if any(uses_house_type(r.condition) for r in rules):
        judgments = _judge_house_types(ctx, track_id)
        if judgments:
            return judgments
    if not unit_ids or not any(uses_unit_attr(r.condition) for r in rules):
        evaluations = evaluate_track_rules(ctx, track_id)
        return [_UnitJudgment(None, ctx, evaluations, evaluate_track_result(evaluations))]
    judgments = []
    for unit_id in unit_ids:
        unit_ctx = ctx.with_unit(ctx.find_recruit_unit(unit_id))
        evaluations = evaluate_track_rules(unit_ctx, track_id)
        judgments.append(
            _UnitJudgment(unit_id, unit_ctx, evaluations, evaluate_track_result(evaluations))
        )
    return judgments


def _judge_house_types(ctx: JudgmentContext, track_id: str) -> list[_UnitJudgment]:
    """경로의 공급 배정(모집단위 × 주택형)마다 계산한다(667). 신청서에서 주택형을 골랐으면 그
    주택형만 본다. 공급 배정이 없으면 빈 목록(모집단위 계산으로 넘어가고 주택형 칸은 판정 불가)."""
    pairs = list_track_house_allocations(ctx.extraction, track_id)
    selected = ctx.request.selected.get("house_type")
    if selected is not None:
        pairs = [p for p in pairs if p[1] == selected] or pairs
    judgments = []
    for unit_id, house_type in pairs:
        unit = ctx.find_recruit_unit(unit_id) if unit_id else None
        house_ctx = ctx.with_unit(unit).with_house_type(house_type)
        evaluations = evaluate_track_rules(house_ctx, track_id)
        judgments.append(
            _UnitJudgment(
                unit_id, house_ctx, evaluations, evaluate_track_result(evaluations), house_type
            )
        )
    return judgments


def _pick_unit(ctx: JudgmentContext, judgments: list[_UnitJudgment]) -> _UnitJudgment:
    """신청서에서 고른 모집단위, 없으면 결과가 가장 좋은 모집단위(같으면 공고 순서).
    모집단위는 신청자가 고르므로 한 곳이라도 지원 가능하면 경로도 지원 가능이다(-386 질문 4).
    결과가 같으면 대표 순위가 높은 쪽을 고른다(주택형 667, 모집단위 687)."""
    if judgments[0].house_type is not None:
        selected_unit = ctx.request.selected.get("recruit_unit")
        pool = [j for j in judgments if j.recruit_unit_id == selected_unit] or judgments
        return min(pool, key=lambda j: rank_order(j.result))
    selected = ctx.request.selected.get("recruit_unit")
    chosen = next((j for j in judgments if j.recruit_unit_id == selected), None)
    return chosen or min(judgments, key=lambda j: rank_order(j.result))


def _list_unit_results(
    judgments: list[_UnitJudgment], unit_ids: list[str], track: TrackResult
) -> list[UnitResult]:
    """모집단위 결과(n/m). 모집단위마다 계산하지 않았으면 모집단위 결과 = 경로 결과(D20)."""
    if judgments[0].recruit_unit_id is None:
        return [UnitResult(recruit_unit_id=u, result=track.result) for u in unit_ids]
    if judgments[0].house_type is not None:
        # 모집단위마다 주택형 중 가장 좋은 결과(667). 계약은 모집단위 단위 그대로다
        best: dict[str, OverallResult] = {}
        for j in judgments:
            if j.recruit_unit_id is None:
                continue
            held = best.get(j.recruit_unit_id)
            if held is None or RESULT_ORDER.index(j.result.result) < RESULT_ORDER.index(held):
                best[j.recruit_unit_id] = j.result.result
        return [UnitResult(recruit_unit_id=u, result=r) for u, r in best.items()]
    return [
        UnitResult(recruit_unit_id=j.recruit_unit_id, result=j.result.result)
        for j in judgments
        if j.recruit_unit_id
    ]


def _build_check_guides(evaluations: list[RuleEvaluation]) -> list[CheckGuide]:
    """직접 확인할 사항(-392). 결격 칼럼 규칙과 재추출 전 막는 자가 확인 규칙(D1), 원문 순서."""
    guides = [e for e in evaluations if e.is_direct_check]
    return [
        CheckGuide(
            rule_id=e.rule_id,
            stage=e.rule.stage.value,
            scope_unit=_to_contract_unit(e.rule.scope_unit),
            columns=[
                CheckColumn(key=c.key, name=c.name or c.key) for c in e.classification.columns
            ],
            evidence_clause_ids=list(e.rule.evidence_clause_ids),
        )
        for e in sorted(guides, key=lambda e: e.rule.source_order)
    ]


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

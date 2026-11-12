"""조건식 해석: 노드 → 조건 결과 5종 + 사유 + 빠진 칸, 규칙 1개 → 규칙 평가(설계 4절 evaluate.py).

판정 엔진 2단계(조건 계산)다. 결합·물을 칸·예상 순위·계약 `Condition`으로 옮기기는 -272가 한다.
D 번호는 S15P31A303-270 판정 엔진 내부 설계의 결정 번호다.
"""

from __future__ import annotations

from collections.abc import Iterator
from dataclasses import dataclass, replace
from datetime import date
from typing import Any, Literal

from oinkoink_ai.judgment.classify import JUDGE, RuleClass, RuleClassification, classify_rule
from oinkoink_ai.judgment.context import (
    NO_COLUMN_FIELD_PREFIX,
    UNJUDGEABLE_FIELD_PREFIXES,
    JudgmentContext,
)
from oinkoink_ai.judgment.contract import REASON_SIDE, ConditionResult, ReasonCode, Tag
from oinkoink_ai.judgment.household import list_scope_members, reads_unsupported_field
from oinkoink_ai.judgment.operands import resolve_operand, to_date
from oinkoink_ai.judgment.values import (
    MET,
    NOT_MET,
    Known,
    Outcome,
    Unjudgeable,
    Value,
    build_value_outcome,
    dedupe,
    merge_values,
    pick_main_reason,
)
from oinkoink_ai.schema.codes import (
    Certainty,
    EffectKind,
    FactSource,
    Grade,
    JudgmentMethod,
    RuleStage,
    ValidationStatus,
)
from oinkoink_ai.schema.expr import (
    AggOperand,
    AllNode,
    AnyNode,
    BetweenNode,
    CmpNode,
    ConstOperand,
    ContainsNode,
    ContextOperand,
    DateDiffOperand,
    DerivedOperand,
    Expr,
    InNode,
    LookupOperand,
    MemberOperand,
    NoticeOperand,
    NotNode,
    Operand,
    PointsSelectedOperand,
    QuantifyNode,
    UnitAttrOperand,
    UserOperand,
)
from oinkoink_ai.schema.models import Rule

UNSUPPORTED = Outcome("NEEDS_REVIEW", ("UNSUPPORTED",))
DECIDED = ("MET", "NOT_MET")
# 조건식이 참일 때의 뜻(-678 D1). REQUIREMENT: 갖춰야 하는 요건(참 = 통과). TRIGGER: 참이면 효과가
# 켜진다(가점·감점·신청 불가·무효). `not` 아래에서는 서로 뒤바뀐다
type ConditionRole = Literal["REQUIREMENT", "TRIGGER"]
# 결과 합치기 순서(D1). 앞에 있는 결과가 하나라도 있으면 그것이 묶음 결과다. 순서에 해당 없음이
# 없으면 해당 없음은 빼고 합친다
_ALL_ORDER: tuple[ConditionResult, ...] = ("NOT_MET", "NEEDS_INPUT", "NEEDS_REVIEW", "MET")
_ANY_ORDER: tuple[ConditionResult, ...] = ("MET", "NEEDS_INPUT", "NEEDS_REVIEW", "NOT_MET")
# 켜는 쪽 all(-678 D1). 없는 것에 대한 비교(계약한 적 없는데 「1년 이내 계약」)는 참일 수 없어
# 해당 없음이 묶음을 해당 없음(켜지지 않음)으로 만든다. 입력 필요보다 앞이라 나머지 칸을 묻지 않는다
_TRIGGER_ALL_ORDER: tuple[ConditionResult, ...] = (
    "NOT_MET",
    "NOT_APPLICABLE",
    "NEEDS_INPUT",
    "NEEDS_REVIEW",
    "MET",
)
_POINTS_EFFECTS = (EffectKind.ADD_POINTS, EffectKind.SUBTRACT_POINTS)
# 조건(금지 상태)이 참이면 막히는 효과(233)
_BLOCKING_EFFECTS = (EffectKind.CANNOT_APPLY, EffectKind.VOID)
# 조건이 켜는 쪽인 효과(-678 D1)
_TRIGGER_EFFECTS = (*_POINTS_EFFECTS, *_BLOCKING_EFFECTS)
# 판정에서 뜻이 정해지지 않은 효과(233). 판정 불가로 덮는다
_UNDEFINED_EFFECTS = (EffectKind.NOT_SELECTABLE, EffectKind.OTHER)
# 신청 판정 종합에 넣지 않는 단계. 재계약 기준은 신청 시점 요건이 아니다(448)
_UNCOUNTED_STAGES = (RuleStage.CONTRACT, RuleStage.RENEW)


@dataclass(frozen=True)
class RuleEvaluation:
    """규칙 1개의 평가. -272가 계약 `Condition`으로 옮긴다."""

    rule: Rule
    result: ConditionResult
    reasons: tuple[ReasonCode, ...]
    main_reason: ReasonCode | None
    missing_fields: tuple[str, ...]
    tags: tuple[Tag, ...]
    counted: bool
    # 모름 때문에 확인 필요가 된 칸(-414 D4)
    unknown_fields: tuple[str, ...] = ()
    # 카탈로그 분류(-392). 직접 확인(결격)이면 계산하지 않고 종합에서 뺀다
    classification: RuleClassification = JUDGE

    @property
    def is_direct_check(self) -> bool:
        return self.classification.kind == RuleClass.DIRECT_CHECK

    @property
    def rule_id(self) -> str:
        return self.rule.rule_id

    @property
    def evidence_clause_ids(self) -> list[str]:
        return self.rule.evidence_clause_ids


# ---- 조건식 ---------------------------------------------------------------


def evaluate_expr(expr: Expr, ctx: JudgmentContext, role: ConditionRole = "REQUIREMENT") -> Outcome:
    """조건식 하나를 계산한다. 경로 식별(D22)의 `type_condition`도 이것으로 계산한다.

    `role`은 조건식이 참일 때의 뜻이다(-678 D1). 규칙 밖(경로 식별·세대범위·서류·적용 행)은
    요건이다.
    """
    match expr:
        case AllNode(all=children):
            order = _TRIGGER_ALL_ORDER if role == "TRIGGER" else _ALL_ORDER
            return _combine([evaluate_expr(c, ctx, role) for c in children], order)
        case AnyNode(any=children):
            return _combine([evaluate_expr(c, ctx, role) for c in children], _ANY_ORDER)
        case NotNode(not_=child):
            flipped: ConditionRole = "REQUIREMENT" if role == "TRIGGER" else "TRIGGER"
            return _negate(evaluate_expr(child, ctx, flipped))
        case CmpNode(cmp=op, left=left, right=right):
            values = [resolve_operand(left, ctx), resolve_operand(right, ctx)]
            return _check_values(values, lambda a, b: _compare(op, a, b))
        case BetweenNode(between=target, min=low, max=high):
            values = [resolve_operand(o, ctx) for o in (target, low, high)]
            return _check_values(values, lambda x, lo, hi: lo <= x <= hi)
        case InNode(in_=target, set=choices):
            return _check_values(
                [resolve_operand(target, ctx)],
                lambda x: any(_is_same_kind(x, c) and x == c for c in choices),
            )
        case ContainsNode(contains=target, any_of=codes):
            return _check_contains(resolve_operand(target, ctx), codes)
        case QuantifyNode():
            return _evaluate_quantify(expr, ctx, role)
    return UNSUPPORTED


def _negate(outcome: Outcome) -> Outcome:
    """MET ↔ NOT_MET. 입력 필요·확인 필요·해당 없음은 그대로 둔다."""
    swapped = {"MET": NOT_MET, "NOT_MET": MET}
    return swapped.get(outcome.result, outcome)


def _combine(outcomes: list[Outcome], order: tuple[ConditionResult, ...]) -> Outcome:
    """all·any 합치기(D1). 사유·빠진 칸·모름 칸은 그 결과를 낸 쪽 것만 모은다. 해당 없음은 순서에
    없으면 빼고 본다(요건의 all·any, 켜는 쪽 any). 켜는 쪽 all은 순서에 있어 묶음을 해당 없음으로
    만든다(-678 D1)."""
    if "NOT_APPLICABLE" not in order:
        outcomes = [o for o in outcomes if o.result != "NOT_APPLICABLE"]
    if not outcomes:
        return Outcome("NOT_APPLICABLE")
    for result in order:
        picked = [o for o in outcomes if o.result == result]
        if picked:
            return Outcome(
                result,
                dedupe([r for o in picked for r in o.reasons]),
                dedupe([f for o in picked for f in o.missing_fields]),
                dedupe([f for o in picked for f in o.unknown_fields]),
            )
    raise AssertionError("결과 5종 밖의 값")


def _evaluate_quantify(node: QuantifyNode, ctx: JudgmentContext, role: ConditionRole) -> Outcome:
    """세대원 전원(all)·하나라도(any). 0명이면 all → MET, any → NOT_MET(D5). 전원(all)은 all과
    같은 순서로 합친다(켜는 쪽이면 해당 없음이 이긴다, -678 D1).

    포함 여부를 모르는 사람(D4)은 조건 결과가 묶음 결과를 바꾸지 못할 때(all의 MET, any의
    NOT_MET)만 그대로 두고, 아니면 포함 여부의 빠진 칸으로 결과를 낸다.
    """
    members = list_scope_members(ctx, node.scope)
    if isinstance(members, Unjudgeable):
        return build_value_outcome(members)
    if node.quantify == "all":
        order = _TRIGGER_ALL_ORDER if role == "TRIGGER" else _ALL_ORDER
    else:
        order = _ANY_ORDER
    neutral = "MET" if node.quantify == "all" else "NOT_MET"
    outcomes = [evaluate_expr(node.where, ctx.with_member(s), role) for s in members.included]
    for subject, uncertainty in members.uncertain:
        outcome = evaluate_expr(node.where, ctx.with_member(subject), role)
        outcomes.append(outcome if outcome.result == neutral else build_value_outcome(uncertainty))
    if not outcomes:
        # 판정 불가 칸을 읽는 조건은 사람이 없어도 판정 불가다(-460, 사례 D)
        if reads_unsupported_field(node.where):
            return build_value_outcome(Unjudgeable("UNSUPPORTED"))
        return MET if node.quantify == "all" else NOT_MET
    return _combine(outcomes, order)


def _check_contains(value: Value, codes: list[str]) -> Outcome:
    """목록에 코드가 하나라도 있으면 MET. 빈 목록은 NOT_MET이다(-416). 목록이 아니면 판정 불가."""
    if not isinstance(value, Known):
        return build_value_outcome(value)
    if not isinstance(value.value, list | tuple):
        return UNSUPPORTED
    return MET if set(codes) & set(value.value) else NOT_MET


def _check_values(values: list[Value], check: Any) -> Outcome:
    """값이 모두 있으면 check로 비교한다. 빠짐 → NEEDS_INPUT, 모름 → NEEDS_REVIEW(D2).
    단위가 둘 이상 붙었는데 다르면 변환하지 않고 판정 불가(D9)."""
    blocked = merge_values(values)
    if blocked is not None:
        return build_value_outcome(blocked)
    known = [v for v in values if isinstance(v, Known)]
    if len({v.unit for v in known if v.unit is not None}) > 1:
        return UNSUPPORTED
    raw = _align_kinds([v.value for v in known])
    if raw is None:
        return UNSUPPORTED
    try:
        return MET if check(*raw) else NOT_MET
    except TypeError:
        return UNSUPPORTED


def _compare(op: str, a: Any, b: Any) -> bool:
    match op:
        case "==":
            return a == b
        case "!=":
            return a != b
        case "<":
            return a < b
        case "<=":
            return a <= b
        case ">":
            return a > b
        case ">=":
            return a >= b
    raise ValueError(op)


def _align_kinds(raw: list[Any]) -> list[Any] | None:
    """비교할 값의 종류(참거짓·숫자·날짜·문자)를 맞춘다. 하나라도 날짜면 모두 날짜로 읽는다."""
    if any(_kind_of(v) == "date" for v in raw):
        dates = [to_date(v) for v in raw]
        return None if None in dates else dates
    if len({_kind_of(v) for v in raw}) > 1:
        return None
    return raw


def _kind_of(value: Any) -> str:
    if isinstance(value, bool):
        return "bool"
    if isinstance(value, int | float):
        return "number"
    if to_date(value) is not None and not isinstance(value, str):
        return "date"
    return type(value).__name__


def _is_same_kind(a: Any, b: Any) -> bool:
    return _kind_of(a) == _kind_of(b)


# ---- 규칙 -----------------------------------------------------------------


def evaluate_rule(rule: Rule, ctx: JudgmentContext) -> RuleEvaluation:
    """규칙 1개. 카탈로그 분류(-392) → 조건식 계산 → 해당 없음(D5) → 효과(233) → 규칙 상태
    덮기(D10)·기준일(D7) → 확정도(D12).

    결과는 효과를 반영한 요건 통과 여부다(233). MET = 이 규칙으로 막히지 않음, NOT_MET = 막힘.
    금지 효과(CANNOT_APPLY·VOID)는 조건이 참이면 NOT_MET이다. 확정도 덮기는 그 뒤의 MET에 건다.

    직접 확인(결격) 규칙은 계산하지 않고 종합에서 뺀 확인 필요(사유 DIRECT_CHECK)로, 절차·기업
    규칙은 판정 대상이 아니라 해당 없음으로 둔다(경로 평가에서 뺀다, D4). 확인 필요 분류(검토 후보·
    카탈로그 밖 칸·섞인 규칙)는 판정 불가로 계산한다.

    사람 값은 규칙의 기준일로 고른다(-624, `read_rule_fact_date`).

    미등록 규칙도 조건식에 칸 없는 요건의 자리표시(`NO_COLUMN|`)가 있으면 원문 모양 그대로 쓴
    조건식이라, 아는 칸만으로 충족 안 됨이면 그대로 둔다(-639). 자리표시는 판정 불가 값이라
    all에서는 충족 안 됨이, any에서는 충족이 이긴다.
    """
    ctx = ctx.with_fact_date(read_rule_fact_date(rule, ctx))
    field_refs = list_field_refs(rule.condition)
    classification = classify_rule(rule, field_refs)
    if classification.kind == RuleClass.DIRECT_CHECK:
        return RuleEvaluation(
            rule=rule,
            result="NEEDS_REVIEW",
            reasons=("DIRECT_CHECK",),
            main_reason="DIRECT_CHECK",
            missing_fields=(),
            tags=(),
            counted=False,
            classification=classification,
        )
    if classification.kind == RuleClass.EXCLUDED:
        return RuleEvaluation(
            rule=rule,
            result="NOT_APPLICABLE",
            reasons=(),
            main_reason=None,
            missing_fields=(),
            tags=(),
            counted=False,
            classification=classification,
        )
    if classification.kind == RuleClass.UNSUPPORTED:
        outcome = UNSUPPORTED
    else:
        outcome = _evaluate_condition(rule, ctx)
    if _is_not_applicable(rule, ctx):
        outcome = Outcome("NOT_APPLICABLE")
    if rule.effect.kind in _BLOCKING_EFFECTS:
        outcome = _negate(outcome)

    base_date_reason, uses_apply_date = _check_base_date(rule, ctx)
    overlays: list[ReasonCode] = []
    if rule.method == JudgmentMethod.UNSUPPORTED or rule.effect.kind in _UNDEFINED_EFFECTS:
        overlays.append("UNSUPPORTED")
    if rule.validation_status == ValidationStatus.UNRESOLVED:
        overlays.extend(r.value for r in rule.failure_reasons or [])
    if base_date_reason is not None:
        overlays.append(base_date_reason)
    if overlays and _keeps_known_not_met(rule, field_refs, outcome, overlays):
        overlays = []
    if overlays:
        # 덮더라도 사용자 쪽 사유(모름·빠짐)는 함께 보여 준다(D10, U4-24)
        user_side = [r for r in outcome.reasons if REASON_SIDE[r] == 0]
        outcome = Outcome(
            "NEEDS_REVIEW",
            dedupe(user_side + overlays),
            outcome.missing_fields if user_side else (),
            outcome.unknown_fields if user_side else (),
        )
    elif (
        rule.certainty == Certainty.NEEDS_REVIEW
        and rule.conflict_group is None
        and outcome.result == "MET"
    ):
        # 확정도 NEEDS_REVIEW 규칙으로는 지원 가능을 내지 않는다(D12). 사유는 해석 불확실(180)
        outcome = Outcome("NEEDS_REVIEW", ("CLAUSE_UNCERTAIN",))

    tags: list[Tag] = []
    if outcome.result in DECIDED and rule.fact_source == FactSource.PUBLIC_RECORD:
        tags.append("INPUT_BASED")
    if uses_apply_date:
        tags.append("TODAY_APPLY")

    return RuleEvaluation(
        rule=rule,
        result=outcome.result,
        reasons=outcome.reasons,
        main_reason=pick_main_reason(outcome.reasons),
        missing_fields=outcome.missing_fields,
        unknown_fields=outcome.unknown_fields,
        tags=tuple(tags),
        counted=rule.grade == Grade.REQUIRED and rule.stage not in _UNCOUNTED_STAGES,
        classification=classification,
    )


def _evaluate_condition(rule: Rule, ctx: JudgmentContext) -> Outcome:
    """자가 확인 규칙은 분류에서 직접 확인·확인 필요로 갈린다(-392). 조건식이 없으면 판정 불가.
    가점·감점·금지 효과의 조건식은 켜는 쪽으로 계산한다(-678 D1)."""
    if rule.method == JudgmentMethod.SELF_CHECK or rule.condition is None:
        return UNSUPPORTED
    role: ConditionRole = "TRIGGER" if rule.effect.kind in _TRIGGER_EFFECTS else "REQUIREMENT"
    return evaluate_expr(rule.condition, ctx, role)


def read_rule_fact_date(rule: Rule, ctx: JudgmentContext) -> date:
    """규칙이 사람 값을 고를 날(-624). 신청일 기준은 판정일, 고정 날짜는 그 날이다. 공고일 기준과
    기준일을 읽지 못한 규칙은 공고일이다. 공고일이 확인 필요(추정)여도 그 날로 고른다(규칙은
    `BASE_DATE_UNKNOWN`으로 덮이지만 사용자 쪽 사유는 함께 보인다)."""
    match rule.base_date:
        case ContextOperand():
            return ctx.judge_date
        case ConstOperand(const=value) if (day := to_date(value)) is not None:
            return day
    return ctx.notice_version.notice_date


def _check_base_date(rule: Rule, ctx: JudgmentContext) -> tuple[ReasonCode | None, bool]:
    """(기준일 때문에 덮을 사유, 기준일이 신청일인지)(D7)."""
    match rule.base_date:
        case NoticeOperand():
            return (None if ctx.is_notice_date_confirmed else "BASE_DATE_UNKNOWN"), False
        case ContextOperand():
            return None, True
        case ConstOperand(const=value) if to_date(value) is not None:
            return None, False
    return "UNSUPPORTED", False


def _is_not_applicable(rule: Rule, ctx: JudgmentContext) -> bool:
    """규칙이 세대범위만 읽는데 그 세대범위가 0명이면 해당 없음(D5).

    세대원 목록은 Java가 확정해서 보낸다고 본다(-271 열린 질문 2).
    """
    scope_id = rule.household_scope_id
    if scope_id is None or rule.condition is None:
        return False
    if _list_condition_subjects(rule.condition) != {scope_id}:
        return False
    members = list_scope_members(ctx, scope_id)
    if isinstance(members, Unjudgeable):
        return False
    return not members.included and not members.uncertain


def _list_condition_subjects(expr: Expr) -> set[str]:
    """조건식이 값을 읽는 대상. 세대범위는 그 id, 본인 값은 "user"."""
    subjects: set[str] = set()
    for item, scope in _iter_operands(expr, None):
        match item:
            case QuantifyNode(scope=s) | AggOperand(scope=s) | DerivedOperand(scope=s):
                subjects.add(s)
            case UserOperand():
                subjects.add("user")
            case MemberOperand():
                subjects.add(scope or "user")
            case ConstOperand() | NoticeOperand() | ContextOperand():
                pass
            case LookupOperand() | DateDiffOperand():
                pass
            case _:
                subjects.add("other")
    return subjects


def _iter_operands(
    expr: Expr | Operand, scope: str | None
) -> Iterator[tuple[QuantifyNode | Operand, str | None]]:
    """조건식 안의 한정자·피연산자(안쪽까지)와 그것을 감싼 한정자의 세대범위."""
    match expr:
        case AllNode(all=children) | AnyNode(any=children):
            for c in children:
                yield from _iter_operands(c, scope)
        case NotNode(not_=child):
            yield from _iter_operands(child, scope)
        case QuantifyNode():
            yield expr, scope
            yield from _iter_operands(expr.where, expr.scope)
        case CmpNode(left=left, right=right):
            yield from _iter_operands(left, scope)
            yield from _iter_operands(right, scope)
        case BetweenNode(between=target, min=low, max=high):
            for o in (target, low, high):
                yield from _iter_operands(o, scope)
        case InNode(in_=target) | ContainsNode(contains=target):
            yield from _iter_operands(target, scope)
        case LookupOperand(key=key):
            yield expr, scope
            for o in key.values():
                yield from _iter_operands(o, scope)
        case DateDiffOperand(date_diff=diff):
            yield expr, scope
            yield from _iter_operands(diff.from_, scope)
            yield from _iter_operands(diff.to, scope)
        case _:
            yield expr, scope


def uses_unit_attr(expr: Expr | None) -> bool:
    """조건식이 모집단위 칸(`unit_attr`)을 읽는지. 읽으면 모집단위마다 다시 계산한다(-386, D20)."""
    return expr is not None and any(
        isinstance(item, UnitAttrOperand) for item, _ in _iter_operands(expr, None)
    )


def uses_house_type(expr: Expr | None) -> bool:
    """조건식이 공급 배정의 주택형(`unit_attr: "house_type"`)을 읽는지. 읽으면 공급 배정마다 다시
    계산한다(667)."""
    return expr is not None and any(
        isinstance(item, UnitAttrOperand) and item.unit_attr == "house_type"
        for item, _ in _iter_operands(expr, None)
    )


def uses_points_selected(expr: Expr | None) -> bool:
    """조건식이 받으려는 배점 항목(`points_selected`)을 읽는지. 서류 선별 사유에 쓴다(-385)."""
    return expr is not None and any(
        isinstance(item, PointsSelectedOperand) for item, _ in _iter_operands(expr, None)
    )


def _keeps_known_not_met(
    rule: Rule,
    field_refs: list[tuple[str, str]],
    outcome: Outcome,
    overlays: list[ReasonCode],
) -> bool:
    """미등록 통과 규칙이 자리표시(`NO_COLUMN|`)를 두고 아는 칸만으로 충족 안 됨이면 확인 필요로
    덮지 않는다(-639). 덮는 사유가 미등록뿐일 때만이다. 기준일·다른 검증 실패는 조건식 자체를
    믿을 수 없어 지금처럼 덮는다."""
    return (
        rule.method == JudgmentMethod.UNSUPPORTED
        and rule.effect.kind not in _UNDEFINED_EFFECTS
        and outcome.result == "NOT_MET"
        and set(overlays) <= {"UNSUPPORTED"}
        and any(name.startswith(NO_COLUMN_FIELD_PREFIX) for _, name in field_refs)
    )


def list_field_refs(expr: Expr | None) -> list[tuple[str, str]]:
    """조건식이 읽는 사람 칸: (`user`·`member`, 칸 이름). 규칙 분류(-392)에 쓴다.
    합계(`agg`)는 세대원 칸이다."""
    if expr is None:
        return []
    refs: list[tuple[str, str]] = []
    for item, _ in _iter_operands(expr, None):
        match item:
            case UserOperand(user=name):
                refs.append(("user", name))
            case MemberOperand(member=name) | AggOperand(member=name):
                refs.append(("member", name))
    return list(dict.fromkeys(refs))


def list_used_fields(expr: Expr) -> list[str]:
    """조건식이 읽는 사람 칸 이름(본인·세대원). 경로 식별의 `used_fields`(D22)에 쓴다."""
    names = [name for item, _ in _iter_operands(expr, None) for name in _read_field_names(item)]
    return list(dedupe(names))


def _read_field_names(item: QuantifyNode | Operand) -> list[str]:
    match item:
        case UserOperand(user=name) | MemberOperand(member=name) | AggOperand(member=name):
            # 엔진이 읽지 못하는 옛 칸(-414 D1)은 쓴 칸으로 내지 않는다
            return [] if name.startswith(UNJUDGEABLE_FIELD_PREFIXES) else [name]
    return []


# ---- 경로 -----------------------------------------------------------------


def list_track_rules(ctx: JudgmentContext, apply_track_id: str) -> list[Rule]:
    """경로에 적용되는 규칙: 그 경로 규칙 + 공고 공통 규칙(D29). 가점·감점 규칙은 뺀다(D13).
    가점 규칙은 `points.py`가 따로 평가한다."""
    return [
        r
        for r in ctx.extraction.rule
        if r.apply_track_id in (None, apply_track_id) and r.effect.kind not in _POINTS_EFFECTS
    ]


def evaluate_track_rules(ctx: JudgmentContext, apply_track_id: str) -> list[RuleEvaluation]:
    """경로의 규칙을 모두 평가하고 같은 충돌 묶음(conflict_group)끼리 맞춘다(D7·D11).
    절차·기업 규칙은 판정 대상이 아니라 뺀다(-392 D4)."""
    evaluations = [
        e
        for e in (evaluate_rule(r, ctx) for r in list_track_rules(ctx, apply_track_id))
        if e.classification.kind != RuleClass.EXCLUDED
    ]
    groups: dict[str, list[int]] = {}
    for i, e in enumerate(evaluations):
        if e.rule.conflict_group is not None:
            groups.setdefault(e.rule.conflict_group, []).append(i)
    for indexes in groups.values():
        members = [evaluations[i] for i in indexes]
        for i, e in zip(indexes, _resolve_conflict(members), strict=True):
            evaluations[i] = e
    return evaluations


def _wait_for_input(members: list[RuleEvaluation]) -> list[RuleEvaluation]:
    """충돌 묶음에 입력 필요가 있으면 NOT_MET을 입력 필요로 맞춘다. 사유는 입력 필요 쪽을 쓴다."""
    waiting = next((e for e in members if e.result == "NEEDS_INPUT"), None)
    if waiting is None:
        return members
    return [
        replace(
            e,
            result="NEEDS_INPUT",
            reasons=waiting.reasons,
            main_reason=waiting.main_reason,
            missing_fields=(),
            unknown_fields=(),
            tags=tuple(t for t in e.tags if t == "TODAY_APPLY"),
        )
        if e.result == "NOT_MET"
        else e
        for e in members
    ]


def _resolve_conflict(members: list[RuleEvaluation]) -> list[RuleEvaluation]:
    """결과가 모두 같으면 CONFLICT_SAME_RESULT를 단다. 확정된 결과끼리 다르면 모두 NEEDS_REVIEW
    (기준일 후보 충돌이면 BASE_DATE_UNKNOWN, 아니면 CLAUSE_CONFLICT). 그 밖(입력 필요 등이 섞임)은
    물어서 풀릴 수 있으니 그대로 두되, NOT_MET이 답을 받기 전에 경로를 탈락시키지 않게
    입력 필요로 맞춘다(-271 열린 질문 3, 448)."""
    results = {e.result for e in members}
    if len(results) == 1:
        return [replace(e, tags=(*e.tags, "CONFLICT_SAME_RESULT")) for e in members]
    if not set(DECIDED) <= results:
        return _wait_for_input(members)
    base_dates = {e.rule.base_date.model_dump_json() for e in members}
    reason: ReasonCode = "BASE_DATE_UNKNOWN" if len(base_dates) > 1 else "CLAUSE_CONFLICT"
    return [
        replace(
            e,
            result="NEEDS_REVIEW",
            reasons=(reason,),
            main_reason=reason,
            missing_fields=(),
            unknown_fields=(),
            tags=tuple(t for t in e.tags if t == "TODAY_APPLY"),
        )
        for e in members
    ]

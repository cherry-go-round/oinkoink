"""규칙 평가 → 계약 `Condition`, 사유 문구 재료(`display`)(D18·D31·-284).

엔진은 문장을 만들지 않고 재료만 낸다. Java는 재료를 넘기고 FE가 문장을 만든다(명세 3장).
비교(`cmp`·`between`·`in`)가 하나면 `field`·`agg`·`user_value`·`threshold`·`base_date`,
비교가 여럿(`all`·`any` 바로 아래 비교)이면 `parts[]`, 세대원 대상이면 `member_ids`를 채운다.
`user_value`는 비교에 쓴 값(만 나이·합계처럼 계산한 값)이고 빠졌거나 모르면 비운다.
기준값을 기준표에서 찾았으면 `threshold.ref`에 표 id·축 값·표 원문 이름을 단다.
그 밖의 꼴(`quantify`·`not`·중첩)은 대상·원문 표시만 채운다.
신청 경로의 유형 구분 조건도 같은 모양으로 낸다(`identification.display`).
"""

from __future__ import annotations

from typing import Any

from oinkoink_ai.judgment.context import UNJUDGEABLE_FIELD_PREFIXES, JudgmentContext
from oinkoink_ai.judgment.contract import Condition, Display, DisplayPart, Threshold, ThresholdRef
from oinkoink_ai.judgment.contract import ScopeUnit as ContractScopeUnit
from oinkoink_ai.judgment.evaluate import RuleEvaluation, evaluate_expr, read_rule_fact_date
from oinkoink_ai.judgment.household import is_unlisted, list_scope_members
from oinkoink_ai.judgment.operands import resolve_operand, to_date
from oinkoink_ai.judgment.values import Known, Unjudgeable
from oinkoink_ai.schema.expr import (
    AggOperand,
    AllNode,
    AnyNode,
    BetweenNode,
    CmpNode,
    ConstOperand,
    ContextOperand,
    DateDiffOperand,
    DerivedOperand,
    Expr,
    InNode,
    LookupOperand,
    NoticeOperand,
    Operand,
    UserOperand,
)
from oinkoink_ai.schema.models import ApplyTrack, Rule

# 기준값 쪽으로 보는 피연산자(공고·표·상수·날짜). 나머지는 사용자 값 쪽이다
_THRESHOLD_OPERANDS = (ConstOperand, LookupOperand, NoticeOperand, ContextOperand)
_FLIPPED_OP = {"<": ">", "<=": ">=", ">": "<", ">=": "<=", "==": "==", "!=": "!="}
_PARENT_RELATIONS = {"PARENT", "STEP_PARENT"}
_Comparison = CmpNode | BetweenNode | InNode
# 원문을 규칙으로 못 만든 조항의 자리 규칙(validate/finalize.py). 대상 항목은 기타로 본다(-352)
_UNSUPPORTED_KEY_PREFIX = "UNSUPPORTED|"
_UNSUPPORTED_TOPIC_CODE = "OTHER_UNSUPPORTED"


def build_condition(evaluation: RuleEvaluation, ctx: JudgmentContext) -> Condition:
    """규칙 평가를 계약 조건으로 옮긴다. 근거 조항은 규칙의 조항 그대로다(D31)."""
    rule = evaluation.rule
    scope_unit = rule.scope_unit
    return Condition(
        rule_id=rule.rule_id,
        topic_code=_find_topic_code(rule),
        scope_unit=ContractScopeUnit(**scope_unit.model_dump(mode="json")) if scope_unit else None,
        stage=rule.stage.value,
        grade=rule.grade.value,
        counted=evaluation.counted,
        result=evaluation.result,
        reasons=list(evaluation.reasons),
        main_reason=evaluation.main_reason,
        tags=list(evaluation.tags),
        conflict_group=rule.conflict_group,
        evidence_clause_ids=list(rule.evidence_clause_ids),
        missing_fields=list(evaluation.missing_fields),
        unknown_fields=list(evaluation.unknown_fields),
        display=build_display(rule, ctx),
    )


def build_display(rule: Rule, ctx: JudgmentContext) -> Display:
    # 사용자 값은 규칙 계산과 같은 날 값이다(-624)
    ctx = ctx.with_fact_date(read_rule_fact_date(rule, ctx))
    data: dict[str, Any] = {
        "subject_label": rule.subject_label,
        "source_label": rule.source_label,
        "target": _find_target(rule, ctx),
        "member_ids": _list_member_ids(rule, ctx),
    }
    return Display(**data, **_read_materials(rule.condition, _read_base_date(rule, ctx), ctx))


def build_track_display(track: ApplyTrack, ctx: JudgmentContext) -> Display | None:
    """유형 구분 조건의 재료(-284). 대상·원문 표시는 경로 원문 표기, 기준일은 공고일이다."""
    if track.type_condition is None:
        return None
    base_date = to_date(_read_value(NoticeOperand(notice="notice_date"), ctx))
    materials = _read_materials(track.type_condition, base_date, ctx)
    label = track.source_label
    return Display(subject_label=label, source_label=label, target="SELF", **materials)


def _read_materials(expr: Expr, base_date: Any, ctx: JudgmentContext) -> dict[str, Any]:
    match expr:
        case CmpNode() | BetweenNode() | InNode():
            user = _find_user_operand(expr)
            user_value, threshold = _read_comparison(expr, ctx)
            return {
                "field": _read_field_name(user),
                "agg": user.agg if isinstance(user, AggOperand) else None,
                "user_value": user_value,
                "threshold": threshold,
                "base_date": base_date,
            }
        case AllNode(all=children) | AnyNode(any=children):
            # 바로 아래 비교만 재료로 낸다. 중첩 묶음은 원문 표시로 대신한다
            comparisons = [c for c in children if isinstance(c, _Comparison)]
            parts = [p for c in comparisons if (p := _build_part(c, ctx)) is not None]
            return {"parts": parts, "base_date": base_date}
    return {}


def _find_topic_code(rule: Rule) -> str:
    """대상 항목 코드. 칸이 생기기 전(-352, 304)에 저장한 규칙은 natural_key 마지막 조각이다."""
    if rule.topic_code:
        return rule.topic_code
    if rule.natural_key.startswith(_UNSUPPORTED_KEY_PREFIX):
        return _UNSUPPORTED_TOPIC_CODE
    return rule.natural_key.rsplit("|", 1)[-1]


def _find_target(rule: Rule, ctx: JudgmentContext) -> str:
    """세대범위가 없으면 본인, 본인이 들면 세대, 부모만이면 부모, 그 밖은 세대원."""
    scope = ctx.find_scope(rule.household_scope_id) if rule.household_scope_id else None
    if scope is None:
        return "SELF"
    relations = {m.relation.value for m in scope.members}
    if "SELF" in relations:
        return "HOUSEHOLD"
    if relations <= _PARENT_RELATIONS:
        return "PARENTS"
    return "MEMBER"


def _list_member_ids(rule: Rule, ctx: JudgmentContext) -> list[str]:
    """세대범위에 드는(또는 포함 여부를 모르는) 세대원 id. 본인은 뺀다."""
    if rule.household_scope_id is None:
        return []
    members = list_scope_members(ctx, rule.household_scope_id)
    if isinstance(members, Unjudgeable):
        return []
    subjects = list(members.included) + [s for s, _ in members.uncertain]
    return [s.member_id for s in subjects if s.member_id is not None and not is_unlisted(s)]


def _read_comparison(node: _Comparison, ctx: JudgmentContext) -> tuple[Any, Threshold]:
    """(사용자 값, 기준값). cmp는 기준값 쪽이 왼쪽이면 오른쪽으로 옮기고 부호를 뒤집는다."""
    if isinstance(node, InNode):
        return _read_value(node.in_, ctx), Threshold(op="in", value=list(node.set))
    if isinstance(node, BetweenNode):
        low, high = (resolve_operand(o, ctx) for o in (node.min, node.max))
        unit = next((v.unit for v in (low, high) if isinstance(v, Known) and v.unit), None)
        return _read_value(node.between, ctx), Threshold(
            op="between", value=[_known(low), _known(high)], unit=unit
        )
    op, user, limit = node.cmp, node.left, node.right
    if isinstance(user, _THRESHOLD_OPERANDS) and not isinstance(limit, _THRESHOLD_OPERANDS):
        op, user, limit = _FLIPPED_OP[op], limit, user
    value = resolve_operand(limit, ctx)
    unit = value.unit if isinstance(value, Known) else None
    threshold = Threshold(op=op, value=_known(value), unit=unit, ref=_read_ref(limit, ctx))
    return _read_value(user, ctx), threshold


def _read_ref(operand: Operand, ctx: JudgmentContext) -> ThresholdRef | None:
    """기준표에서 찾은 기준값의 출처. 축 값은 판정 때와 같게 계산하고, 모르면 비운다."""
    if not isinstance(operand, LookupOperand):
        return None
    table = ctx.find_table(operand.lookup)
    if table is None:
        return None
    axes = {name: _read_value(key, ctx) for name, key in operand.key.items()}
    return ThresholdRef(
        lookup_table_id=table.lookup_table_id, axes=axes, source_label=table.source_label
    )


def _find_user_operand(node: _Comparison) -> Operand:
    """비교의 사용자 값 쪽. cmp는 기준값 쪽이 왼쪽이면 오른쪽이다(_read_comparison과 같음)."""
    match node:
        case InNode():
            return node.in_
        case BetweenNode():
            return node.between
    if isinstance(node.left, _THRESHOLD_OPERANDS) and not isinstance(
        node.right, _THRESHOLD_OPERANDS
    ):
        return node.right
    return node.left


def _build_part(node: _Comparison, ctx: JudgmentContext) -> DisplayPart | None:
    user = _find_user_operand(node)
    name = _read_field_name(user)
    if name is None:
        return None
    user_value, threshold = _read_comparison(node, ctx)
    return DisplayPart(
        field=name,
        agg=user.agg if isinstance(user, AggOperand) else None,
        user_value=user_value,
        threshold=threshold,
        result=evaluate_expr(node, ctx).result,
    )


def _read_field_name(operand: Operand) -> str | None:
    match operand:
        case UserOperand(user=name) | AggOperand(member=name):
            # 엔진이 읽지 못하는 옛 칸(-414 D1)은 화면 재료로 내지 않는다
            return None if name.startswith(UNJUDGEABLE_FIELD_PREFIXES) else name
        case DerivedOperand(derived=name):
            return name
        case DateDiffOperand(date_diff=diff):
            return _read_field_name(diff.from_) or _read_field_name(diff.to)
    return None


def _read_value(operand: Operand, ctx: JudgmentContext) -> Any:
    return _known(resolve_operand(operand, ctx))


def _known(value: object) -> Any:
    return value.value if isinstance(value, Known) else None


def _read_base_date(rule: Rule, ctx: JudgmentContext) -> Any:
    return to_date(_read_value(rule.base_date, ctx))

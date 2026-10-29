"""규칙 평가 → 계약 `Condition`, 사유 문구 재료(`display`)(D18·D31).

엔진은 문장을 만들지 않고 재료만 낸다. 문장은 Java가 정해진 틀로 만든다(명세 4.8 EVD-01).
비교가 하나면 `user_value`·`threshold`·`base_date`, 비교가 여럿(`all`·`any` 바로 아래 비교)이면
`parts[]`, 세대원 대상이면 `member_ids`를 채운다. `user_value`는 비교에 쓴 값(만 나이·합계처럼
계산한 값)이고 빠졌거나 모르면 비운다. 그 밖의 꼴(`quantify`·`not`·중첩)은 대상·원문 표시만 채운다.
"""

from __future__ import annotations

from typing import Any

from oinkoink_ai.judgment.context import JudgmentContext
from oinkoink_ai.judgment.contract import Condition, Display, DisplayPart, Threshold
from oinkoink_ai.judgment.contract import ScopeUnit as ContractScopeUnit
from oinkoink_ai.judgment.evaluate import RuleEvaluation, evaluate_expr
from oinkoink_ai.judgment.household import list_scope_members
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
    LookupOperand,
    NoticeOperand,
    Operand,
    UserOperand,
)
from oinkoink_ai.schema.models import Rule

# 기준값 쪽으로 보는 피연산자(공고·표·상수·날짜). 나머지는 사용자 값 쪽이다
_THRESHOLD_OPERANDS = (ConstOperand, LookupOperand, NoticeOperand, ContextOperand)
_FLIPPED_OP = {"<": ">", "<=": ">=", ">": "<", ">=": "<=", "==": "==", "!=": "!="}
_PARENT_RELATIONS = {"PARENT", "STEP_PARENT"}


def build_condition(evaluation: RuleEvaluation, ctx: JudgmentContext) -> Condition:
    """규칙 평가를 계약 조건으로 옮긴다. 근거 조항은 규칙의 조항 그대로다(D31)."""
    rule = evaluation.rule
    scope_unit = rule.scope_unit
    return Condition(
        rule_id=rule.rule_id,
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
        display=build_display(rule, ctx),
    )


def build_display(rule: Rule, ctx: JudgmentContext) -> Display:
    data: dict[str, Any] = {
        "subject_label": rule.subject_label,
        "source_label": rule.source_label,
        "target": _find_target(rule, ctx),
        "member_ids": _list_member_ids(rule, ctx),
    }
    match rule.condition:
        case CmpNode() | BetweenNode():
            user_value, threshold = _read_comparison(rule.condition, ctx)
            data |= {
                "user_value": user_value,
                "threshold": threshold,
                "base_date": _read_base_date(rule, ctx),
            }
        case AllNode(all=children) | AnyNode(any=children):
            # 바로 아래 비교만 재료로 낸다. 중첩 묶음은 문장 틀이 원문 표시로 대신한다
            comparisons = [c for c in children if isinstance(c, CmpNode | BetweenNode)]
            data["parts"] = [p for c in comparisons if (p := _build_part(c, ctx)) is not None]
            data["base_date"] = _read_base_date(rule, ctx)
    return Display(**data)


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
    return [s.member_id for s in subjects if s.member_id is not None]


def _read_comparison(node: CmpNode | BetweenNode, ctx: JudgmentContext) -> tuple[Any, Threshold]:
    """(사용자 값, 기준값). cmp는 기준값 쪽이 왼쪽이면 오른쪽으로 옮기고 부호를 뒤집는다."""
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
    return _read_value(user, ctx), Threshold(op=op, value=_known(value), unit=unit)


def _build_part(node: CmpNode | BetweenNode, ctx: JudgmentContext) -> DisplayPart | None:
    user = node.between if isinstance(node, BetweenNode) else node.left
    if isinstance(node, CmpNode) and isinstance(user, _THRESHOLD_OPERANDS):
        user = node.right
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
            return name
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

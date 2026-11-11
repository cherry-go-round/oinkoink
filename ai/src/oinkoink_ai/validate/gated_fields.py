"""조건부 칸 요건 비교에 그 조건을 묶는다(S15P31A303-679).

카탈로그 `shown_when` 조건이 꺼진 사람에게는 그 칸을 묻지 않고 해당 없음으로 둔다. 판정 엔진은
해당 없음 비교를 빼고 `all`·`any`를 합치므로, 갖춰야 하는 요건(「해당 자치구 3년 이상 거주」)이
다른 비교와 `all`로 묶이면 해당 없음인 사람에게 나머지만으로 참이 된다. 원래 그 사람은 요건을
갖추지 못한 것이다.

그래서 `all` 안에서 조건부 칸만 읽는 갈래가 「값 없음」이면 거짓(요건)이고, 같은 `all`에 그
조건에 걸리지 않는 다른 갈래가 있으면 `all[조건, 갈래]`로 바꾼다. 바꾸지 않는 것:

- 「값 없음」이면 참인 갈래(상한 비교). 빠져도 결과가 같다.
- `any` 갈래. 다른 갈래로만 판단하는 것이 원문 뜻이다.
- 갈래가 모두 같은 조건에 걸린 규칙. 규칙 전체가 해당 없음이 되어 빠지는 것이 맞다.
- 조건 칸을 이미 읽는 규칙, `not` 아래 갈래(뜻이 뒤집힌다. 표시만 한다).

조건을 식으로 옮길 수 없으면(공고 지역 `EQ_NOTICE_REGION`, 자녀 행 칸) 규칙을 「확인 필요」
(`UNRESOLVED`, `UNSUPPORTED`)로 둔다.
"""

from collections.abc import Iterator, Mapping, Sequence
from dataclasses import dataclass, field
from typing import Any

from oinkoink_ai.catalog import read_catalog_json
from oinkoink_ai.schema.codes import FailureReason, ValidationStatus
from oinkoink_ai.schema.models import Rule

_UNSUPPORTED = FailureReason.UNSUPPORTED.value
_NUMBER_TYPES = ("LONG", "INT", "DECIMAL")
_CHILDREN = ("all", "any")


@dataclass
class GateAlignment:
    rules: list[Rule]
    marks: list[str] = field(default_factory=list)


@dataclass(frozen=True)
class _Gate:
    """칸 하나의 표시 조건. `expr`는 같은 뜻의 조건식(옮길 수 없으면 None)."""

    key: str
    columns: frozenset[str]
    expr: dict[str, Any] | None


@dataclass
class _Change:
    wrapped: list[str] = field(default_factory=list)
    unsupported: list[str] = field(default_factory=list)
    negated: list[str] = field(default_factory=list)


def align_gated_fields(
    rules: Sequence[Rule], catalog: Mapping[str, Any] | None = None
) -> GateAlignment:
    """조건부 칸 요건 갈래를 그 조건과 묶는다. 바꿀 것이 없는 규칙은 그대로 둔다."""
    columns = (catalog or read_catalog_json())["columns"]
    gates = list_field_gates(columns)
    types = {c["key"]: (c.get("value") or {}).get("type") for c in columns}
    result = GateAlignment(rules=[])
    for rule in rules:
        if rule.condition is None:
            result.rules.append(rule)
            continue
        data = rule.model_dump(mode="json", by_alias=True)
        read = set(_iter_user_fields(data["condition"]))
        change = _Change()
        data["condition"] = _rewrite(data["condition"], gates, types, read, change, negated=False)
        if not (change.wrapped or change.unsupported or change.negated):
            result.rules.append(rule)
            continue
        for text in change.negated:
            result.marks.append(f"679 {rule.rule_id}: not 아래 조건부 칸 {text} → 그대로 둠")
        if change.unsupported:
            reasons = list(dict.fromkeys([*(data.get("failure_reasons") or []), _UNSUPPORTED]))
            data = rule.model_dump(mode="json", by_alias=True)
            data["validation_status"] = ValidationStatus.UNRESOLVED.value
            data["failure_reasons"] = reasons
            result.marks.append(
                f"679 {rule.rule_id}: 조건을 식으로 옮길 수 없는 조건부 칸 "
                f"{', '.join(change.unsupported)} → 확인 필요"
            )
            result.rules.append(Rule.model_validate(data))
            continue
        if not change.wrapped:
            result.rules.append(rule)
            continue
        result.marks.append(
            f"679 {rule.rule_id}: 조건부 칸 {', '.join(change.wrapped)}에 표시 조건을 묶음"
        )
        result.rules.append(Rule.model_validate(data))
    return result


def list_field_gates(columns: Sequence[Mapping[str, Any]]) -> dict[str, _Gate]:
    """칸 키 → 표시 조건. 계산 칸은 입력 칸이 모두 같은 조건에 걸렸을 때 그 조건을 물려받는다."""
    gates: dict[str, _Gate] = {}
    for column in columns:
        shown = column.get("shown_when")
        if shown:
            gates[column["key"]] = _Gate(
                key=repr(_sorted(shown)),
                columns=frozenset(_iter_gate_columns(shown)),
                expr=_to_expr(shown),
            )
    for column in columns:
        inputs = (column.get("derived_from") or {}).get("inputs") or []
        found = {gates[i].key for i in inputs if i in gates}
        if (
            column["key"] not in gates
            and inputs
            and len(found) == 1
            and all(i in gates for i in inputs)
        ):
            gates[column["key"]] = gates[inputs[0]]
    return gates


def _rewrite(
    node: Any,
    gates: dict[str, _Gate],
    types: dict[str, str | None],
    read: set[str],
    change: _Change,
    negated: bool,
) -> Any:
    if not isinstance(node, dict):
        return node
    if "not" in node:
        node["not"] = _rewrite(node["not"], gates, types, read, change, not negated)
        return node
    if "quantify" in node:
        return node  # 세대원 칸은 사람 칸 조건과 다르다
    if "any" in node:
        node["any"] = [_rewrite(c, gates, types, read, change, negated) for c in node["any"]]
        return node
    if "all" not in node:
        return node
    children = node["all"]
    gate_of = [_find_branch_gate(c, gates) for c in children]
    out = []
    for index, child in enumerate(children):
        gate = gate_of[index]
        others = [g for i, g in enumerate(gate_of) if i != index]
        mixed = any(g is None or g.key != gate.key for g in others) if gate else False
        if gate is None or not mixed or gate.columns & read or not _is_requirement(child, types):
            out.append(_rewrite(child, gates, types, read, change, negated))
            continue
        name = ", ".join(sorted(set(_iter_user_fields(child))))
        if negated:
            change.negated.append(name)
            out.append(child)
        elif gate.expr is None:
            change.unsupported.append(name)
            out.append(child)
        else:
            change.wrapped.append(name)
            out.append({"all": [gate.expr, child]})
    node["all"] = out
    return node


def _find_branch_gate(node: Any, gates: dict[str, _Gate]) -> _Gate | None:
    """갈래가 읽는 사용자 칸이 모두 같은 조건에 걸렸으면 그 조건. 세대원 칸이 있으면 None."""
    if _has_key(node, ("quantify", "member", "agg")):
        return None
    fields = set(_iter_user_fields(node))
    if not fields or any(f not in gates for f in fields):
        return None
    keys = {gates[f].key for f in fields}
    return gates[next(iter(fields))] if len(keys) == 1 else None


def _is_requirement(node: Any, types: dict[str, str | None]) -> bool:
    """조건부 칸을 「값 없음」(0·거짓·빈 목록·없음)으로 두었을 때 거짓이면 요건이다."""
    return _evaluate_empty(node, types) is False


def _evaluate_empty(node: Any, types: dict[str, str | None]) -> bool | None:
    if not isinstance(node, dict):
        return None
    if "all" in node:
        results = [_evaluate_empty(c, types) for c in node["all"]]
        return None if None in results else all(results)
    if "any" in node:
        results = [_evaluate_empty(c, types) for c in node["any"]]
        return True if True in results else (None if None in results else False)
    if "not" in node:
        inner = _evaluate_empty(node["not"], types)
        return None if inner is None else not inner
    if "cmp" in node:
        left, right = _empty_value(node["left"], types), _empty_value(node["right"], types)
        return _compare(node["cmp"], left, right)
    if "between" in node:
        value = _empty_value(node["between"], types)
        low, high = _empty_value(node["min"], types), _empty_value(node["max"], types)
        if value is None:
            return False
        return _compare(">=", value, low) is not False and _compare("<=", value, high) is not False
    if "in" in node:
        value = _empty_value(node["in"], types)
        return value in node.get("set", []) if value is not None else False
    if "contains" in node:
        value = _empty_value(node["contains"], types)
        return bool(set(value or []) & set(node.get("any_of", [])))
    return None


def _empty_value(operand: Any, types: dict[str, str | None]) -> Any:
    """사용자 칸은 값 없음, 상수는 그 값, 나머지(공고 날짜·표 조회 등)는 없음."""
    if not isinstance(operand, dict):
        return None
    if "const" in operand:
        return operand["const"]
    if "user" in operand:
        kind = types.get(operand["user"])
        if kind == "BOOL":
            return False
        if kind in _NUMBER_TYPES:
            return 0
        if kind == "ENUM_LIST":
            return []
    return None


def _compare(op: str, left: Any, right: Any) -> bool:
    if left is None or right is None:
        return op == "!=" and left != right
    try:
        return {
            "==": left == right,
            "!=": left != right,
            "<": left < right,
            "<=": left <= right,
            ">": left > right,
            ">=": left >= right,
        }[op]
    except TypeError:
        return False


def _to_expr(shown: Mapping[str, Any]) -> dict[str, Any] | None:
    """표시 조건 → 같은 뜻의 조건식. 공고 지역·자녀 행 칸은 옮길 수 없다(None)."""
    for name in _CHILDREN:
        if name in shown:
            parts = [_to_expr(part) for part in shown[name]]
            return None if any(p is None for p in parts) else {name: parts}
    column, op, value = shown["column"], shown["op"], shown.get("value")
    if "[]" in column:
        return None
    user = {"user": column}
    if op == "EQ":
        return {"cmp": "==", "left": user, "right": {"const": value, "unit": None}}
    if op == "GT":
        return {"cmp": ">", "left": user, "right": {"const": value, "unit": None}}
    if op == "CONTAINS_ANY":
        return {"contains": user, "any_of": list(value)}
    return None


def _iter_gate_columns(shown: Mapping[str, Any]) -> Iterator[str]:
    for name in _CHILDREN:
        for part in shown.get(name, []):
            yield from _iter_gate_columns(part)
    if "column" in shown:
        yield shown["column"]


def _iter_user_fields(node: Any) -> Iterator[str]:
    if isinstance(node, dict):
        if isinstance(node.get("user"), str):
            yield node["user"]
        for value in node.values():
            yield from _iter_user_fields(value)
    elif isinstance(node, list):
        for value in node:
            yield from _iter_user_fields(value)


def _has_key(node: Any, keys: tuple[str, ...]) -> bool:
    if isinstance(node, dict):
        return any(k in node for k in keys) or any(_has_key(v, keys) for v in node.values())
    if isinstance(node, list):
        return any(_has_key(v, keys) for v in node)
    return False


def _sorted(value: Any) -> Any:
    if isinstance(value, dict):
        return {k: _sorted(value[k]) for k in sorted(value)}
    if isinstance(value, list):
        return [_sorted(v) for v in value]
    return value

"""규칙의 주택형 상수를 공급 배정의 주택형 이름으로 맞춘다(S15P31A303-667).

주택형마다 순위·자격이 다른 공고(GH 국민임대 「39형/49형 거주지 · 59형 청약 횟수」)는 규칙이
`{"unit_attr": "house_type"}`로 공급 배정의 주택형을 읽는다(판정 엔진이 공급 배정마다 계산).
LLM은 주택형을 「39」·「39형」·「39㎡」처럼 다르게 쓸 수 있어, 숫자·영문 꼴로 공급 배정 이름에
맞춘다. 맞는 공급 배정이 없는 상수가 있으면 그 규칙은 판정을 믿을 수 없어 「확인 필요」
(`UNRESOLVED`, `REF_UNRESOLVED`)로 둔다.
"""

import re
from collections.abc import Sequence
from dataclasses import dataclass, field
from typing import Any

from oinkoink_ai.schema.codes import FailureReason, ValidationStatus
from oinkoink_ai.schema.models import Rule, SupplyAllocation

_REF_UNRESOLVED = FailureReason.REF_UNRESOLVED.value
_HOUSE_ATTR = {"unit_attr": "house_type"}
# 주택형 이름의 꼴: 앞 숫자(소수 포함)와 바로 뒤 영문(「49A형」 → 49A). 「형」·「㎡」·빈칸은 버린다
_HOUSE_KEY = re.compile(r"(\d+(?:\.\d+)?)\s*([A-Za-z]*)")


@dataclass
class HouseTypeAlignment:
    rules: list[Rule]
    marks: list[str] = field(default_factory=list)


def align_house_types(
    rules: Sequence[Rule], allocations: Sequence[SupplyAllocation]
) -> HouseTypeAlignment:
    """주택형 칸을 읽는 규칙의 상수를 공급 배정 이름으로 바꾼다. 다른 규칙은 그대로 둔다."""
    labels: dict[str, str] = {}
    for allocation in allocations:
        key = _house_key(allocation.house_type)
        if key is not None:
            labels.setdefault(key, allocation.house_type)
    result = HouseTypeAlignment(rules=[])
    for rule in rules:
        if rule.condition is None:
            result.rules.append(rule)
            continue
        data = rule.model_dump(mode="json", by_alias=True)
        before = repr(data["condition"])
        unmatched: list[str] = []
        if not _rewrite(data["condition"], labels, unmatched):
            result.rules.append(rule)
            continue
        if not unmatched and repr(data["condition"]) == before:
            result.rules.append(rule)  # 이미 공급 배정 이름이다
            continue
        if unmatched:
            reasons = list(dict.fromkeys([*(data.get("failure_reasons") or []), _REF_UNRESOLVED]))
            data["validation_status"] = ValidationStatus.UNRESOLVED.value
            data["failure_reasons"] = reasons
            result.marks.append(
                f"667 {rule.rule_id}: 공급 배정에 없는 주택형 {', '.join(unmatched)} → 확인 필요"
            )
        else:
            result.marks.append(f"667 {rule.rule_id}: 주택형을 공급 배정 이름으로 맞춤")
        result.rules.append(Rule.model_validate(data))
    return result


def _house_key(label: str | None) -> str | None:
    match = _HOUSE_KEY.search(label or "")
    return f"{match.group(1)}{match.group(2).upper()}" if match else None


def _rewrite(node: Any, labels: dict[str, str], unmatched: list[str]) -> bool:
    """조건식 안의 주택형 비교(`==`·`in`) 상수를 바꾼다. 주택형 칸을 읽었으면 참."""
    if isinstance(node, list):
        return any([_rewrite(item, labels, unmatched) for item in node])
    if not isinstance(node, dict):
        return False
    found = False
    if node.get("in") == _HOUSE_ATTR and isinstance(node.get("set"), list):
        node["set"] = [_align(v, labels, unmatched) for v in node["set"]]
        found = True
    if "cmp" in node:
        for side, other in (("left", "right"), ("right", "left")):
            const = node.get(other)
            if node.get(side) == _HOUSE_ATTR and isinstance(const, dict) and "const" in const:
                const["const"] = _align(const["const"], labels, unmatched)
                found = True
    for key, value in node.items():
        if key not in ("set",) and isinstance(value, (dict, list)):
            found = _rewrite(value, labels, unmatched) or found
    return found


def _align(value: Any, labels: dict[str, str], unmatched: list[str]) -> Any:
    key = _house_key(str(value))
    label = labels.get(key) if key is not None else None
    if label is None:
        unmatched.append(str(value))
        return value
    return label

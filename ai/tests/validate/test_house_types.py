"""주택형 상수 맞추기(667): 규칙의 주택형을 공급 배정 이름으로 바꾸고, 없으면 확인 필요."""

import json
from pathlib import Path

from oinkoink_ai.schema.models import Rule, SupplyAllocation
from oinkoink_ai.validate.house_types import align_house_types

SAMPLE = json.loads(
    (
        Path(__file__).parents[1] / "fixtures" / "extraction_samples" / "jeju-youth-purchase.json"
    ).read_text("utf-8")
)
HOUSE = {"unit_attr": "house_type"}
INCOME = {"cmp": "<=", "left": {"user": "applicant_monthly_income"}, "right": {"const": 1}}


def _rule(condition: dict) -> Rule:
    return Rule.model_validate(SAMPLE["rule"][0] | {"condition": condition})


def _allocations(*house_types: str) -> list[SupplyAllocation]:
    base = SAMPLE["supply_allocation"][0]
    return [
        SupplyAllocation.model_validate(
            base | {"supply_allocation_id": f"SA-{i}", "house_type": t, "natural_key": f"K{i}"}
        )
        for i, t in enumerate(house_types)
    ]


def _condition(rule: Rule) -> dict:
    return json.loads(rule.model_dump_json(by_alias=True, exclude_none=True))["condition"]


def test_house_type_consts_follow_allocation_labels() -> None:
    """「39」·「49형」·「59㎡」을 공급 배정의 「39형」·「49형」·「59형」으로 맞춘다."""
    rule = _rule(
        {
            "any": [
                {"all": [{"in": HOUSE, "set": ["39", "49형"]}, INCOME]},
                {"cmp": "==", "left": HOUSE, "right": {"const": "59㎡"}},
            ]
        }
    )

    result = align_house_types([rule], _allocations("39형", "49형", "59형"))

    fixed = result.rules[0]
    first, second = _condition(fixed)["any"]
    assert first["all"][0]["set"] == ["39형", "49형"]
    assert second["right"]["const"] == "59형"
    assert fixed.validation_status == rule.validation_status
    assert len(result.marks) == 1


def test_unknown_house_type_marks_rule_unresolved() -> None:
    """공급 배정에 없는 주택형이면 그 규칙은 확인 필요(REF_UNRESOLVED)다."""
    rule = _rule({"in": HOUSE, "set": ["84"]})

    fixed = align_house_types([rule], _allocations("39형", "49A")).rules[0]

    assert fixed.validation_status == "UNRESOLVED"
    assert "REF_UNRESOLVED" in (fixed.failure_reasons or [])


def test_rules_without_house_type_or_already_aligned_are_unchanged() -> None:
    plain = _rule(INCOME)
    aligned = _rule({"in": HOUSE, "set": ["39형"]})

    result = align_house_types([plain, aligned], _allocations("39형"))

    assert result.rules == [plain, aligned]
    assert result.marks == []

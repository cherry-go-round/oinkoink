"""배점 두 벌 후처리(873): 같은 배점이 다른 항목 코드로 붙으면 코드를 하나로 맞춘다."""

import json
from pathlib import Path

from oinkoink_ai.schema.models import ApplyTrack, Rule
from oinkoink_ai.validate.points_duplicates import align_points_duplicates

SAMPLE = json.loads(
    (
        Path(__file__).parents[1] / "fixtures" / "extraction_samples" / "jeju-youth-purchase.json"
    ).read_text("utf-8")
)
SINGLE_PARENT = {"cmp": "==", "left": {"user": "is_single_parent"}, "right": {"const": True}}
NEWLYWED = {"cmp": "==", "left": {"user": "is_married_or_engaged"}, "right": {"const": True}}
ALWAYS_TRUE = {"cmp": "==", "left": {"const": True}, "right": {"const": True}}


def _tracks(*keys: str) -> list[ApplyTrack]:
    base = SAMPLE["apply_track"][0]
    return [
        ApplyTrack.model_validate(
            base | {"apply_track_id": f"AT-M08-{key}", "natural_key": f"{key.upper()}|G|D"}
        )
        for key in keys
    ]


def _points(rule_id: str, item: str, condition: dict, order: int, *, value=3, track="general"):
    return Rule.model_validate(
        SAMPLE["rule"][0]
        | {
            "rule_id": rule_id,
            "apply_track_id": f"AT-M08-{track}" if track else None,
            "stage": "SELECT",
            "condition": condition,
            "effect": {"kind": "ADD_POINTS", "value": value},
            "points_item": item,
            "source_order": order,
            "natural_key": f"GENERAL|G|D|-|SELECT|{item}_{order}",
        }
    )


def test_duplicate_points_rules_share_one_item_code() -> None:
    """21061 꼴: 두 묶음이 같은 ④ 배점을 다른 코드로 뽑으면 규칙이 많은 코드로 맞춘다."""
    rules = [
        _points("R-aaaaaaaa-B12-17", "POINTS_SINGLE_PARENT", SINGLE_PARENT, 1),
        _points("R-aaaaaaaa-B13-15", "POINTS_NEWLYWED", NEWLYWED, 2),
        _points("R-aaaaaaaa-B13-17", "POINTS_NEWLYWED", SINGLE_PARENT, 3),
    ]

    result = align_points_duplicates(rules, _tracks("general"))

    assert [r.points_item for r in result.rules] == ["POINTS_NEWLYWED"] * 3
    assert [r.rule_id for r in result.rules] == [r.rule_id for r in rules]
    assert len(result.marks) == 1


def test_different_condition_or_value_kept() -> None:
    """조건이나 점수가 다르면 다른 배점이라 그대로 둔다."""
    rules = [
        _points("R-aaaaaaaa-B12-17", "POINTS_SINGLE_PARENT", SINGLE_PARENT, 1),
        _points("R-aaaaaaaa-B13-18", "POINTS_NEWLYWED", NEWLYWED, 2),
        _points("R-aaaaaaaa-B13-17", "POINTS_FAMILY", SINGLE_PARENT, 3, value=2),
    ]

    result = align_points_duplicates(rules, _tracks("general"))

    assert result.rules == rules
    assert result.marks == []


def test_always_true_placeholders_not_compared() -> None:
    """845 꼴: 늘 참인 자리표시 규칙은 점수가 같아도 서로 다른 항목일 수 있어 그대로 둔다."""
    rules = [
        _points("R-aaaaaaaa-B11-07", "POINTS_DEPENDENTS", ALWAYS_TRUE, 1),
        _points("R-aaaaaaaa-B11-13", "POINTS_CHILDREN", ALWAYS_TRUE, 2),
    ]

    assert align_points_duplicates(rules, _tracks("general")).rules == rules


def test_same_rule_on_other_track_kept() -> None:
    """경로가 다른 규칙끼리는 같은 경로에서 함께 더해지지 않으니 그대로 둔다."""
    rules = [
        _points("R-aaaaaaaa-B12-17", "POINTS_SINGLE_PARENT", SINGLE_PARENT, 1),
        _points("R-aaaaaaaa-B13-17", "POINTS_NEWLYWED", SINGLE_PARENT, 2, track="youth"),
    ]

    assert align_points_duplicates(rules, _tracks("general", "youth")).rules == rules


def test_common_rule_duplicates_track_rule() -> None:
    """공통 규칙은 모든 경로에 걸리므로 경로 규칙과 두 벌이면 맞춘다."""
    rules = [
        _points("R-aaaaaaaa-B12-17", "POINTS_SINGLE_PARENT", SINGLE_PARENT, 1, track=None),
        _points("R-aaaaaaaa-B13-17", "POINTS_FAMILY", SINGLE_PARENT, 2),
    ]

    result = align_points_duplicates(rules, _tracks("general"))

    assert {r.points_item for r in result.rules} == {"POINTS_SINGLE_PARENT"}

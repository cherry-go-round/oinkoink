"""재추출 계획의 문제 모양(S15P31A303-500)."""

import json
from pathlib import Path

import pytest

from oinkoink_ai.schema.models import Rule
from oinkoink_ai.schema.result import ExtractionResult
from oinkoink_ai.validate.shapes import (
    SHAPES,
    find_shape_hits,
    is_unsupported_without_placeholder,
    list_hit_bundles,
    read_bundle_id,
)

SAMPLE = Path(__file__).parents[1] / "fixtures" / "extraction_samples" / "jeju-youth-purchase.json"
ALWAYS = {"cmp": "==", "left": {"const": True}, "right": {"const": True}}
HOUSE = {"cmp": "==", "left": {"user": "owns_house"}, "right": {"const": False}}
PLACEHOLDER = {"cmp": "==", "left": {"user": "NO_COLUMN|시설장 추천"}, "right": {"const": True}}


def _sample() -> dict:
    return json.loads(SAMPLE.read_text(encoding="utf-8"))


def _rule(rule_id: str, **changes) -> dict:
    base = next(r for r in _sample()["rule"] if r["rule_id"] == "R-M08-05")  # ASSIGN_RANK
    return base | {"rule_id": rule_id, "natural_key": rule_id} | changes


def _result(*rules: dict) -> ExtractionResult:
    sample = _sample()
    sample["rule"] = [*sample["rule"], *rules]
    return ExtractionResult.model_validate(sample)


def test_read_bundle_id() -> None:
    assert read_bundle_id("R-dc65ddce-B12-07") == "B12"
    assert read_bundle_id("R-dc65ddce-B12-U01") == "B12"
    assert read_bundle_id("R-c4213762-DOC-B19-08") == "DOC-B19"
    assert read_bundle_id("R-M08-05") is None


@pytest.mark.parametrize(
    ("changes", "expected"),
    [
        ({"method": "UNSUPPORTED", "condition": HOUSE}, True),  # 아는 칸만 → 맞음
        ({"method": "UNSUPPORTED", "condition": {"any": [HOUSE, PLACEHOLDER]}}, False),
        ({"method": "UNSUPPORTED", "condition": ALWAYS}, False),  # 표현할 요건 없음
        ({"method": "ENGINE", "condition": HOUSE}, False),
        (
            {
                "method": "UNSUPPORTED",
                "condition": HOUSE,
                "effect": {"kind": "CANNOT_APPLY", "value": None, "formula": None},
            },
            False,  # 막는 효과는 엔진이 직접 확인
        ),
    ],
)
def test_unsupported_without_placeholder(changes: dict, expected: bool) -> None:
    rule = Rule.model_validate(_rule("R-aaaaaaaa-B12-07", **changes))
    assert is_unsupported_without_placeholder(rule) is expected


def test_find_hits_and_bundles() -> None:
    result = _result(
        _rule("R-aaaaaaaa-B12-07", method="UNSUPPORTED", condition=HOUSE),
        _rule("R-aaaaaaaa-B12-08", method="UNSUPPORTED", condition=HOUSE),
        _rule(
            "R-aaaaaaaa-B07-U01",
            method="UNSUPPORTED",
            condition=ALWAYS,
            source_label="재추출까지 출력 없음: 소득 표",
        ),
    )

    hits = find_shape_hits(result)

    assert {(h.shape, h.rule_id) for h in hits} == {
        ("unsupported_without_placeholder", "R-aaaaaaaa-B12-07"),
        ("unsupported_without_placeholder", "R-aaaaaaaa-B12-08"),
        ("output_missing", "R-aaaaaaaa-B07-U01"),
    }
    assert list_hit_bundles(hits) == ["B12", "B07"]
    assert [h.rule_id for h in find_shape_hits(result, ["output_missing"])] == [
        "R-aaaaaaaa-B07-U01"
    ]
    assert set(SHAPES) == {"unsupported_without_placeholder", "output_missing"}

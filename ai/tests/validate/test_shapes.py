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
    assert set(SHAPES) == {
        "unsupported_without_placeholder",
        "unsupported_rank_always",
        "selected_unit_const",
        "output_missing",
    }


SELECTED_UNIT = {
    "all": [
        {"cmp": "==", "left": {"selected": "recruit_unit"}, "right": {"const": "평택고덕"}},
        {"in": {"user": "residence_sigungu"}, "set": ["경기도 평택시"]},
    ]
}


def test_find_rank_placeholder_and_selected_unit() -> None:
    """657 GH 경기행복주택: 청년 1순위 항상 참 자리표시(B11), 신혼부부 단지 이름 비교(B13)."""
    result = _result(
        _rule("R-aaaaaaaa-B11-07", method="UNSUPPORTED", condition=ALWAYS),
        _rule("R-aaaaaaaa-B11-08", method="UNSUPPORTED", condition=HOUSE),
        _rule("R-aaaaaaaa-B13-10", condition=SELECTED_UNIT),
        _rule("R-aaaaaaaa-B13-11", condition=ALWAYS),  # ENGINE 항상 참은 맞지 않음
    )

    hits = find_shape_hits(result, ["unsupported_rank_always", "selected_unit_const"])

    assert {(h.shape, h.rule_id) for h in hits} == {
        ("unsupported_rank_always", "R-aaaaaaaa-B11-07"),
        ("selected_unit_const", "R-aaaaaaaa-B13-10"),
    }

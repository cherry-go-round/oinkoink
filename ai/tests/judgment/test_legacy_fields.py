"""옛 칸 이름 → 카탈로그 식별자 변환(S15P31A303-414 D1·D2). 임시 변환이라 -415·-402 뒤 지운다."""

import json
from datetime import date
from pathlib import Path
from typing import Any

from pydantic import TypeAdapter

from oinkoink_ai.judgment import DetailRequest
from oinkoink_ai.judgment.context import UNSUPPORTED_FIELD_PREFIX
from oinkoink_ai.judgment.legacy_fields import (
    replace_legacy_request_fields,
    replace_legacy_rule_fields,
)
from oinkoink_ai.schema import ExtractionResult
from oinkoink_ai.schema.expr import Expr

TESTS_DIR = Path(__file__).parents[1]
SAMPLE_DIR = TESTS_DIR / "fixtures" / "extraction_samples"
EXPR = TypeAdapter(Expr)


def load_json(path: Path) -> dict:
    return json.loads(path.read_text(encoding="utf-8"))


def convert(expr: dict) -> Any:
    """조건식 하나를 규칙에 넣어 바꾼 뒤 JSON으로 돌려준다."""
    sample = load_json(SAMPLE_DIR / "jeju-youth-purchase.json")
    sample["rule"][0]["condition"] = expr
    extraction = replace_legacy_rule_fields(ExtractionResult.model_validate(sample))
    return EXPR.dump_python(
        extraction.rule[0].condition, mode="json", by_alias=True, exclude_none=True
    )


def cmp(left: dict, op: str, right: dict) -> dict:
    return {"cmp": op, "left": left, "right": right}


def is_true(field: str, value: bool = True) -> dict:
    return cmp({"user": field}, "==", {"const": value})


# ---- 규칙 쪽(D1) -----------------------------------------------------------


def test_renamed_fields() -> None:
    """이름만 바뀐 칸. 세대원 칸은 세대원 행 칼럼 이름이다."""
    assert convert(cmp({"user": "monthly_income"}, "<=", {"const": 1})) == cmp(
        {"user": "applicant_monthly_income"}, "<=", {"const": 1}
    )
    assert convert(is_true("owns_house_self", False)) == is_true("owns_house", False)
    quantify = {
        "quantify": "any",
        "scope": "HS-M08-parents",
        "where": cmp({"member": "same_registry"}, "==", {"const": True}),
    }
    assert convert(quantify)["where"] == cmp(
        {"member": "is_resident_together"}, "==", {"const": True}
    )
    agg = {"agg": "sum", "member": "total_asset", "scope": "HS-M08-self-parents"}
    assert convert(cmp(agg, "<=", {"const": 1}))["left"]["member"] == "total_assets"


def test_changed_shape_equality_is_rewritten() -> None:
    """모양이 바뀐 칸은 `== 상수` 꼴만 같은 뜻의 카탈로그 조건으로 바꾼다."""
    assert convert(is_true("study_work_status", "UNIVERSITY")) == is_true("is_university_student")
    assert convert(cmp({"user": "study_work_status"}, "!=", {"const": "JOB_SEEKER"})) == is_true(
        "is_job_seeker", False
    )
    married = {"all": [is_true("is_married_or_engaged"), is_true("is_engaged", False)]}
    single = {"any": [is_true("is_married_or_engaged", False), is_true("is_engaged")]}
    assert convert(is_true("is_married")) == married
    assert convert(is_true("is_married", False)) == single
    assert convert(cmp({"const": False}, "!=", {"user": "is_married"})) == married
    assert convert({"in": {"user": "study_work_status"}, "set": ["UNIVERSITY", "JOB_SEEKER"]}) == {
        "any": [is_true("is_university_student"), is_true("is_job_seeker")]
    }


def test_family_type_is_rewritten() -> None:
    """혼인 형태(`family_type`)는 기혼·예비혼 칸으로, 한부모는 계산 칸 `is_single_parent`로
    읽는다."""
    engaged = {"all": [is_true("is_married_or_engaged"), is_true("is_engaged")]}
    assert convert(is_true("family_type", "ENGAGED")) == engaged
    assert convert(cmp({"user": "family_type"}, "!=", {"const": "ENGAGED"})) == {"not": engaged}
    assert convert(is_true("family_type", "SINGLE")) == is_true("is_married_or_engaged", False)
    assert convert(is_true("family_type", "SINGLE_PARENT")) == is_true("is_single_parent")
    assert convert({"in": {"user": "family_type"}, "set": ["COUPLE", "ENGAGED"]}) == {
        "any": [
            {"all": [is_true("is_married_or_engaged"), is_true("is_engaged", False)]},
            engaged,
        ]
    }


def test_unconvertible_fields_are_marked_unsupported() -> None:
    """대응 칸이 없거나 꼴이 맞지 않는 옛 칸은 판정 불가 표시를 단다(D1-2)."""
    marked = UNSUPPORTED_FIELD_PREFIX
    assert convert(is_true("study_work_status", "EMPLOYED")) == is_true(
        f"{marked}study_work_status", "EMPLOYED"
    )
    assert convert(is_true("family_type", "OTHER"))["left"] == {"user": f"{marked}family_type"}
    alive = {
        "quantify": "all",
        "scope": "S",
        "where": cmp({"member": "alive"}, "==", {"const": True}),
    }
    assert convert(alive)["where"]["left"] == {"member": f"{marked}alive"}
    assert convert({"in": {"user": "study_work_status"}, "set": ["EMPLOYED"]})["in"] == {
        "user": f"{marked}study_work_status"
    }


def test_catalog_names_are_left_alone() -> None:
    sample = load_json(SAMPLE_DIR / "jeju-youth-purchase.json")
    sample["rule"][0]["condition"] = is_true("is_university_student")
    extraction = ExtractionResult.model_validate(sample)
    assert replace_legacy_rule_fields(extraction).rule[0] is extraction.rule[0]


# ---- 요청 쪽(D2) -----------------------------------------------------------


def make_request(
    facts: dict, unknown: list[str] | None = None, members: list | None = None
) -> DetailRequest:
    return DetailRequest.model_validate(
        {
            "request_id": "R",
            "judge_date": date(2026, 11, 5).isoformat(),
            "notice_version_id": "NV-T-1",
            "person": {
                "profile_version": 1,
                "facts": facts,
                "unknown_fields": unknown or [],
                "members": members or [],
                "history": {"state": "NONE"},
            },
        }
    )


def test_request_old_names_are_replaced() -> None:
    request = make_request(
        {"monthly_income": 1, "study_work_status": "JOB_SEEKER", "is_married": True},
        unknown=["total_asset", "study_work_status"],
        members=[
            {
                "member_id": "M1",
                "relation": "PARENT",
                "facts": {"same_registry": True, "total_asset": 2},
            }
        ],
    )
    person = replace_legacy_request_fields(request).person

    assert person.facts == {
        "study_work_status": "JOB_SEEKER",
        "is_married": True,
        "applicant_monthly_income": 1,
        "is_university_student": False,
        "is_job_seeker": True,
        "is_married_or_engaged": True,
        "is_engaged": False,
    }
    assert person.unknown_fields == [
        "applicant_total_assets",
        "is_university_student",
        "is_job_seeker",
    ]
    assert person.members[0].facts == {"is_resident_together": True, "total_assets": 2}


def test_request_catalog_names_win_and_engaged() -> None:
    """이미 카탈로그 이름으로 온 값은 그대로 둔다. 예비부부(ENGAGED)는 기혼·예비혼 + 예비혼이다."""
    request = make_request({"owns_house_self": True, "owns_house": False, "family_type": "ENGAGED"})
    facts = replace_legacy_request_fields(request).person.facts
    assert facts["owns_house"] is False
    assert (facts["is_married_or_engaged"], facts["is_engaged"]) == (True, True)


def test_request_family_type_single_parent() -> None:
    facts = replace_legacy_request_fields(
        make_request({"family_type": "SINGLE_PARENT"})
    ).person.facts
    assert (facts["is_married_or_engaged"], facts["is_single_parent"]) == (False, True)
    assert "is_engaged" not in facts


def test_request_without_old_names_is_unchanged() -> None:
    request = make_request({"applicant_monthly_income": 1, "is_married_or_engaged": False})
    assert replace_legacy_request_fields(request) is request

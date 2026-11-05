"""옛 칸 이름 규칙 → 카탈로그 식별자 변환(S15P31A303-414 D1). 임시 변환이라 -415 재추출 뒤 지운다.

요청 쪽 변환(D2)은 -402에서 지웠다.
"""

import json
from pathlib import Path
from typing import Any

from pydantic import TypeAdapter

from oinkoink_ai.judgment.context import UNSUPPORTED_FIELD_PREFIX
from oinkoink_ai.judgment.legacy_fields import replace_legacy_rule_fields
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


def test_benefit_and_disabled_fields_become_list_comparison() -> None:
    """본인 수급·장애 예/아니오 → 목록 칸 포함 비교(-416)."""
    benefit = convert(cmp({"user": "is_education_benefit"}, "==", {"const": True}))
    assert benefit == {"contains": {"user": "recipient_benefit_types"}, "any_of": ["EDUCATION"]}
    disabled = convert(cmp({"user": "is_disabled"}, "==", {"const": True}))
    assert disabled == {"contains": {"user": "registered_disabled_relations"}, "any_of": ["SELF"]}
    negated = convert(cmp({"user": "is_housing_benefit"}, "==", {"const": False}))
    assert negated == {
        "not": {"contains": {"user": "recipient_benefit_types"}, "any_of": ["HOUSING"]}
    }


def test_income_base_reads_workplace() -> None:
    converted = convert(cmp({"user": "income_base_sigungu"}, "==", {"const": "x"}))
    assert converted["left"] == {"user": "workplace_sigungu"}


def test_member_benefit_stays_unsupported() -> None:
    """세대원 수급은 사람별 칸이 없어 재추출로 푼다(-416 열린 질문 3)."""
    where = cmp({"member": "is_basic_livelihood"}, "==", {"const": True})
    converted = convert({"quantify": "any", "scope": "HS-M08-parents", "where": where})
    assert converted["where"]["left"] == {
        "member": f"{UNSUPPORTED_FIELD_PREFIX}is_basic_livelihood"
    }

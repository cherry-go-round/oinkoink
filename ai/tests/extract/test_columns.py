"""추출 칼럼 목록은 카탈로그에서 만든다. AI가 새 칼럼을 정하지 않는다(S15P31A303-415)."""

import json
import re
from pathlib import Path

import pytest

from oinkoink_ai.catalog import Category, get_column_catalog
from oinkoink_ai.catalog.models import ValueType
from oinkoink_ai.extract.columns import (
    COLUMN_OPTIONS,
    DISQUALIFICATION_COLUMNS,
    LIST_COLUMNS,
    MEMBER_COLUMNS,
    MEMBER_RELATIONS,
    USER_COLUMNS,
)
from oinkoink_ai.extract.llm_models import CODE_FIELDS, DOC_CODE_FIELDS, list_code_values
from oinkoink_ai.extract.prompts import build_doc_system_prompt, build_system_prompt
from oinkoink_ai.judgment.derived import HOUSEHOLD_TOTAL_COLUMNS, NO_MATERIAL_COLUMNS
from oinkoink_ai.judgment.legacy_fields import replace_legacy_rule_fields
from oinkoink_ai.schema import ExtractionResult

SAMPLES = Path(__file__).parents[1] / "fixtures" / "extraction_samples"
CATALOG = {c.key: c for c in get_column_catalog().columns}
# 옛 임시 목록의 이름 중 카탈로그에 없는 것. 지시에 남으면 엔진이 판정 불가로 읽는다
OLD_NAMES = (
    "owns_house_self",
    "family_type",
    "study_work_status",
    "is_married",
    "is_householder",
    "graduation_or_dropout_date",
    "dual_income",
    "school_sido",
    "income_base_sido",
    "total_asset",
    "is_basic_livelihood",
    "is_near_poverty",
    "single_parent_certified",
    "is_disabled",
    "same_registry",
    "lived_with_before_split",
    "parents_divorced",
)


def test_user_columns_all_come_from_catalog() -> None:
    assert set(USER_COLUMNS) <= set(CATALOG)


@pytest.mark.parametrize(
    "category",
    [Category.REVIEW_CANDIDATE, Category.PROCEDURE, Category.COMPANY],
)
def test_categories_not_judged_are_left_out(category: Category) -> None:
    assert not [k for k in USER_COLUMNS if CATALOG[k].category == category]


def test_list_values_and_empty_options_are_left_out() -> None:
    """비교는 값 하나끼리만 한다. 선택지가 없는 코드 칸은 값을 지어내게 된다."""
    values = [CATALOG[k].value for k in USER_COLUMNS if CATALOG[k].value]
    assert not [v for v in values if v.type in (ValueType.MAP, ValueType.LIST)]
    lists = {
        k for k in USER_COLUMNS if CATALOG[k].value and CATALOG[k].value.type == ValueType.ENUM_LIST
    }
    assert lists <= LIST_COLUMNS and lists
    assert not [v for v in values if v.type == ValueType.ENUM and not v.options]
    assert "parents_family_status" not in USER_COLUMNS
    assert not [k for k in USER_COLUMNS if k.startswith("children[")]


def test_notice_specific_keys_are_included() -> None:
    assert "is_industrial_complex_worker" in USER_COLUMNS
    assert "is_sh_low_income_newlywed_designated" in USER_COLUMNS


def test_derived_columns_read_by_engine_are_included() -> None:
    for key in ("is_basic_livelihood_recipient", "is_near_poor", "is_single_parent"):
        assert key in USER_COLUMNS and CATALOG[key].category == Category.DERIVED


def test_household_conditions_use_scope_only() -> None:
    """무주택·소득·자산·자동차는 세대범위로만 쓴다(11/05 지영 결정, S15P31A303-460)."""
    for key in (
        "household_member_owns_house",
        "is_homeless_household_member",
        "household_monthly_income",
        "household_total_assets",
        "household_car_value",
        "parents_monthly_income",
        "parents_total_assets",
        "parents_car_value",
        "parents_are_homeless",
    ):
        assert key not in USER_COLUMNS
    assert "항상 세대범위로 씁니다" in build_system_prompt()
    assert "is_fetus" in MEMBER_COLUMNS


def test_columns_without_material_go_to_unsupported() -> None:
    """재료가 없어 계산하지 않는 칸은 써도 항상 확인 필요다(S15P31A303-416).

    배우자 청약통장만 본인 칸과 any 로 묶으려고 준다(S15P31A303-542).
    """
    assert set(USER_COLUMNS) & NO_MATERIAL_COLUMNS == {"spouse_has_subscription_account"}
    assert not set(USER_COLUMNS) & HOUSEHOLD_TOTAL_COLUMNS


def test_spouse_subscription_column_is_offered_for_any() -> None:
    """542: 「본인 또는 배우자 중 1인 청약저축」을 본인 칸만으로 좁히지 않는다."""
    assert "배우자 청약통장 보유" in USER_COLUMNS["spouse_has_subscription_account"]
    assert "spouse_has_subscription_account" in build_system_prompt()


def test_list_columns_are_offered_with_codes() -> None:
    assert LIST_COLUMNS <= set(USER_COLUMNS)
    assert "HOUSING" in USER_COLUMNS["recipient_benefit_types"]
    assert COLUMN_OPTIONS["recipient_benefit_types"] == (
        "LIVELIHOOD",
        "MEDICAL",
        "HOUSING",
        "EDUCATION",
    )
    assert '"contains"' in build_system_prompt()


def test_disqualification_columns_match_catalog() -> None:
    expected = {
        c.key for c in get_column_catalog().columns if c.category == Category.DISQUALIFICATION
    }
    assert DISQUALIFICATION_COLUMNS == expected and len(expected) == 9


def test_options_come_from_catalog() -> None:
    assert COLUMN_OPTIONS["disability_severity"] == CATALOG["disability_severity"].value.options


def test_member_columns_are_household_rows() -> None:
    assert "is_resident_together" in MEMBER_COLUMNS and "total_assets" in MEMBER_COLUMNS
    assert "alive" not in MEMBER_COLUMNS and "same_registry" not in MEMBER_COLUMNS
    assert "STEP_PARENT" not in MEMBER_RELATIONS


@pytest.mark.parametrize("build", [build_system_prompt, build_doc_system_prompt])
def test_prompts_have_no_old_names_or_self_check(build) -> None:
    prompt = build()
    assert "SELF_CHECK" not in prompt
    for name in OLD_NAMES:
        assert not re.search(rf"\b{name}\b", prompt), name


def test_rule_prompt_separates_disqualification_columns() -> None:
    prompt = build_system_prompt()
    assert "has_illegal_sublease_record" in prompt
    assert "다른 컬럼과 한 조건식에 섞지 않습니다" in prompt


def test_prompts_offer_no_self_check_method() -> None:
    assert "SELF_CHECK" not in list_code_values("rules.method")
    assert "SELF_CHECK" not in list_code_values("doc_requirements.method")
    assert "rules.method" in CODE_FIELDS and "doc_requirements.method" in DOC_CODE_FIELDS


def _replace_legacy(left: dict) -> dict:
    """규칙 하나를 판정 직전 옛 이름 변환에 넣고 왼쪽 피연산자를 돌려준다."""
    sample = json.loads((SAMPLES / "jeju-youth-purchase.json").read_text(encoding="utf-8"))
    sample["rule"][0]["condition"] = {"cmp": "==", "left": left, "right": {"const": True}}
    extraction = replace_legacy_rule_fields(ExtractionResult.model_validate(sample))
    dumped = extraction.rule[0].model_dump(mode="json", by_alias=True)
    return dumped["condition"]["left"]


@pytest.mark.parametrize("name", sorted(USER_COLUMNS))
def test_engine_conversion_keeps_user_columns(name: str) -> None:
    """새 규칙의 칸 이름을 엔진의 옛 이름 변환이 바꾸면 칸이 어긋난다(-414)."""
    assert _replace_legacy({"user": name}) == {"user": name}


@pytest.mark.parametrize("name", sorted(MEMBER_COLUMNS))
def test_engine_conversion_keeps_member_columns(name: str) -> None:
    assert _replace_legacy({"member": name}) == {"member": name}


def test_engine_conversion_keeps_marked_column() -> None:
    assert _replace_legacy({"user": "UNSUPPORTED|x"}) == {"user": "UNSUPPORTED|x"}

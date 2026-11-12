"""계산 칼럼과 목록 포함 비교(S15P31A303-416)."""

import copy
import json
from pathlib import Path
from typing import Any

import pytest
from pydantic import TypeAdapter

from oinkoink_ai.catalog import Category, get_column_catalog
from oinkoink_ai.judgment.context import JudgmentContext
from oinkoink_ai.judgment.contract import DetailRequest
from oinkoink_ai.judgment.derived import (
    COMPUTED_COLUMNS,
    HOUSEHOLD_TOTAL_COLUMNS,
    NO_MATERIAL_COLUMNS,
)
from oinkoink_ai.judgment.evaluate import evaluate_expr
from oinkoink_ai.judgment.operands import resolve_operand
from oinkoink_ai.judgment.values import Known, Missing, Unjudgeable, Unknown
from oinkoink_ai.schema import ExtractionResult
from oinkoink_ai.schema.expr import Expr, Operand

FIXTURES = Path(__file__).parents[1] / "fixtures"
EXPR: TypeAdapter[Any] = TypeAdapter(Expr)
OPERAND: TypeAdapter[Any] = TypeAdapter(Operand)
JUDGE_DATE = "2026-11-05"


def _load(path: str) -> dict:
    return json.loads((FIXTURES / path).read_text(encoding="utf-8"))


SAMPLE = _load("extraction_samples/jeju-youth-purchase.json")
REQUEST = _load("judgment_cases/U4-01.json")["request"]


def context(
    facts: dict | None = None,
    members: list[dict] | None = None,
    unknown: tuple[str, ...] = (),
    not_applicable: tuple[str, ...] = (),
    recruit_units: list[dict] | None = None,
) -> JudgmentContext:
    sample = copy.deepcopy(SAMPLE)
    if recruit_units is not None:
        base = sample["recruit_unit"][0]
        sample["recruit_unit"] = [base | unit for unit in recruit_units]
    request = copy.deepcopy(REQUEST)
    request["judge_date"] = JUDGE_DATE
    request["person"].update(
        facts=facts or {},
        members=members or [],
        unknown_fields=list(unknown),
        not_applicable_fields=list(not_applicable),
    )
    return JudgmentContext.create(
        ExtractionResult.model_validate(sample), DetailRequest.model_validate(request)
    )


def read(name: str, *args: Any, **kwargs: Any):
    return resolve_operand(OPERAND.validate_python({"user": name}), context(*args, **kwargs))


def run(expr: dict, ctx: JudgmentContext):
    return evaluate_expr(EXPR.validate_python(expr), ctx)


def test_every_derived_column_is_decided() -> None:
    """카탈로그 계산 칼럼 40개가 계산·세대범위·재료 없음 중 하나로 빠짐없이 정해져 있다(501 +2)."""
    catalog = get_column_catalog()
    derived = {
        c.key
        for c in catalog.columns
        if c.category in (Category.DERIVED, Category.WORKPLACE_DERIVED)
    }
    decided = COMPUTED_COLUMNS | HOUSEHOLD_TOTAL_COLUMNS | NO_MATERIAL_COLUMNS
    assert decided == derived and len(derived) == 40
    assert len(HOUSEHOLD_TOTAL_COLUMNS) == 8
    assert not COMPUTED_COLUMNS & NO_MATERIAL_COLUMNS


@pytest.mark.parametrize("name", sorted(HOUSEHOLD_TOTAL_COLUMNS | NO_MATERIAL_COLUMNS))
def test_uncomputed_column_needs_review_without_asking(name: str) -> None:
    assert read(name) == Unjudgeable("UNSUPPORTED")


def test_request_value_comes_first() -> None:
    """정답·평가 요청은 계산 칸 값을 직접 넣는다."""
    assert read("is_near_poor", {"is_near_poor": True}) == Known(True)
    assert read("is_near_poor", unknown=("is_near_poor",)) == Unknown(("is_near_poor",))


@pytest.mark.parametrize(
    ("name", "codes", "expected"),
    [
        ("is_near_poor", ["NEAR_POOR"], True),
        ("is_near_poor", ["LIVELIHOOD"], False),
        ("is_single_parent_support_target", ["SINGLE_PARENT"], True),
        ("is_basic_livelihood_recipient", ["MEDICAL"], True),
        ("is_basic_livelihood_recipient", ["EDUCATION"], False),
        ("is_basic_livelihood_recipient", [], False),
        (
            "recipient_benefit_types",
            ["HOUSING", "NEAR_POOR", "EDUCATION"],
            ["HOUSING", "EDUCATION"],
        ),
    ],
)
def test_welfare_columns(name: str, codes: list[str], expected: Any) -> None:
    assert read(name, {"welfare_qualifications": codes}) == Known(expected)


def test_welfare_states_ask_material_only() -> None:
    assert read("is_near_poor") == Missing(("welfare_qualifications",))
    assert read("is_near_poor", unknown=("welfare_qualifications",)) == Unknown(
        ("welfare_qualifications",)
    )
    # 7-1 「해당 없음」은 수급이 아니다
    assert read("is_near_poor", not_applicable=("welfare_qualifications",)) == Known(False)


def test_disabled_household() -> None:
    assert read("household_has_registered_disabled", {"registered_disabled_relations": []}) == (
        Known(False)
    )
    assert read(
        "household_has_registered_disabled", {"registered_disabled_relations": ["SELF"]}
    ) == Known(True)


def test_dual_income() -> None:
    both = {"applicant_monthly_income": 1, "spouse_monthly_income": 1}
    assert read("has_dual_income", both) == Known(True)
    assert read("has_dual_income", both | {"spouse_monthly_income": 0}) == Known(False)
    assert read(
        "has_dual_income",
        {"applicant_monthly_income": 1},
        not_applicable=("spouse_monthly_income",),
    ) == Known(False)
    assert read("has_dual_income", {"is_married_or_engaged": False}) == Known(False)
    assert read("has_dual_income", {"is_married_or_engaged": True}) == Missing(
        ("applicant_monthly_income", "spouse_monthly_income")
    )


def test_household_size_counts_people_once() -> None:
    """온보딩 세대원 행은 인원 칸으로 세어 두 번 세지 않고, 따로 사는 가족은 넣지 않는다."""
    facts = {
        "is_married_or_engaged": True,
        "has_co_registered_members": True,
        "co_registered_counts": {"PARENT": 2},
    }
    members = [
        {"member_id": "p1", "relation": "PARENT", "facts": {"is_resident_together": True}},
        {"member_id": "p2", "relation": "PARENT", "facts": {"is_resident_together": True}},
        {"member_id": "m", "relation": "PARENT", "facts": {"is_resident_together": False}},
        {"member_id": "c", "relation": "CHILD", "facts": {"birth_date": "2020-01-01"}},
    ]
    assert read("household_size", facts, members) == Known(5)


def test_household_size_states() -> None:
    alone = {"is_married_or_engaged": False, "has_co_registered_members": False}
    assert read("household_size", alone) == Known(1)
    assert read("is_living_alone", alone) == Known(True)
    assert read("household_size", {"has_co_registered_members": False}) == Missing(
        ("is_married_or_engaged",)
    )
    registered = alone | {"has_co_registered_members": True}
    assert read("household_size", registered, unknown=("co_registered_counts",)) == Unknown(
        ("co_registered_counts",)
    )


def test_subscription_join_period() -> None:
    assert read("subscription_join_period_months", {"subscription_join_date": "2025-11-05"}) == (
        Known(12)
    )
    assert read("subscription_join_period_months", {"subscription_join_date": "2025-11-06"}) == (
        Known(11)
    )
    assert read("subscription_join_period_months") == Missing(("subscription_join_date",))


def test_family_columns() -> None:
    assert read("is_expecting_marriage", {"is_engaged": True}) == Known(True)
    assert read("is_expecting_marriage", not_applicable=("is_engaged",)) == Known(False)
    single = {"is_married_or_engaged": False, "has_children": True}
    assert read("is_single_parent", single) == Known(True)
    assert read("is_single_parent", single | {"has_children": False}) == Known(False)
    assert read("is_single_parent", single | {"is_married_or_engaged": True}) == Known(False)
    assert read("is_single_parent", {"has_children": True}) == Missing(("is_married_or_engaged",))


def test_registered_relation_columns() -> None:
    relations = {"has_co_registered_members": True, "co_registered_relations": ["PARENT"]}
    assert read("lives_with_parents", relations) == Known(True)
    assert read("lives_with_parents", {"has_co_registered_members": False}) == Known(False)
    married = {"is_married_or_engaged": True}
    assert read("spouse_registered_separately", married | relations) == Known(True)
    together = relations | {"co_registered_relations": ["SPOUSE"]}
    assert read("spouse_registered_separately", married | together) == Known(False)
    assert read(
        "spouse_registered_separately", married | {"has_co_registered_members": False}
    ) == Known(True)


def test_workplace_region() -> None:
    units = [{"sido": "경기도", "sigungu": "의정부시"}]
    inside = {"workplace_sido": "경기도", "workplace_sigungu": "경기도 의정부시"}
    assert read("workplace_in_housing_region", inside, recruit_units=units) == Known(True)
    other = inside | {"workplace_sigungu": "경기도 수원시"}
    assert read("workplace_in_housing_region", other, recruit_units=units) == Known(False)
    assert read("workplace_in_housing_region", recruit_units=units) == Missing(("workplace_sido",))
    nowhere = [{"sido": None, "sigungu": None}]
    assert read("workplace_in_housing_region", inside, recruit_units=nowhere) == Unjudgeable(
        "NO_EVIDENCE"
    )


def _child(birth: str, **facts: Any) -> dict:
    return {"member_id": "c1", "relation": "CHILD", "facts": {"birth_date": birth} | facts}


def test_spouse_sido_comes_from_sigungu() -> None:
    """배우자는 시·도를 묻지 않는다. 시·군·구 값의 앞부분이 시·도다(501 정선 신혼부부 2순위)."""
    facts = {"spouse_residence_sigungu": "강원특별자치도 정선군"}

    assert read("spouse_residence_sido", facts) == Known("강원특별자치도")
    assert isinstance(read("spouse_workplace_sido", unknown=("spouse_workplace_sigungu",)), Unknown)
    rank2 = {"in": {"user": "spouse_residence_sido"}, "set": ["강원특별자치도"]}
    assert run(rank2, context(facts)).result == "MET"


def test_is_fetus_comes_from_birth_date() -> None:
    assert read("is_pregnant", {"has_children": True}, [_child("2027-01-01")]) == Known(True)
    assert read("is_pregnant", {"has_children": True}, [_child("2020-01-01")]) == Known(False)
    assert read("is_pregnant", {"has_children": False}) == Known(False)

    where = {"cmp": "==", "left": {"member": "is_fetus"}, "right": {"const": True}}
    node = {"quantify": "any", "scope": "HS-CHILD", "where": where}
    sample = copy.deepcopy(SAMPLE)
    scope = copy.deepcopy(sample["household_scope"][0])
    scope.update(household_scope_id="HS-CHILD", members=[{"relation": "CHILD"}])
    sample["household_scope"] = [scope]
    request = copy.deepcopy(REQUEST)
    request["judge_date"] = JUDGE_DATE
    request["person"].update(
        facts={"has_co_registered_members": False},
        members=[_child("2027-01-01")],
        unknown_fields=[],
        not_applicable_fields=[],
    )
    ctx = JudgmentContext.create(
        ExtractionResult.model_validate(sample), DetailRequest.model_validate(request)
    )
    assert run(node, ctx).result == "MET"


def test_fetus_owns_nothing_so_nothing_is_asked() -> None:
    subjects = context({}, [_child("2027-01-01")]).list_member_subjects()
    fetus = subjects[0]
    assert fetus.get_fact("owns_house") == Known(False)
    assert fetus.get_fact("monthly_income") == Known(0)
    assert fetus.get_fact("is_resident_together") == Known(True)  # 653: 묻지 않는 칸
    born = context({}, [_child("2020-01-01")]).list_member_subjects()[0]
    assert born.get_fact("is_fetus") == Known(False)
    assert isinstance(born.get_fact("owns_house"), Missing)


CONTAINS = {"contains": {"user": "recipient_benefit_types"}, "any_of": ["EDUCATION", "HOUSING"]}


@pytest.mark.parametrize(
    ("kwargs", "result"),
    [
        ({"facts": {"recipient_benefit_types": ["HOUSING"]}}, "MET"),
        ({"facts": {"recipient_benefit_types": ["LIVELIHOOD"]}}, "NOT_MET"),
        ({"facts": {"recipient_benefit_types": []}}, "NOT_MET"),
        ({"facts": {"recipient_benefit_types": "HOUSING"}}, "NEEDS_REVIEW"),
        ({"unknown": ("recipient_benefit_types",)}, "NEEDS_REVIEW"),
        ({"not_applicable": ("recipient_benefit_types",)}, "NOT_APPLICABLE"),
        ({"facts": {"welfare_qualifications": ["EDUCATION"]}}, "MET"),
        ({}, "NEEDS_INPUT"),
    ],
)
def test_contains_states(kwargs: dict, result: str) -> None:
    assert run(CONTAINS, context(**kwargs)).result == result


def test_contains_asks_material_column() -> None:
    assert run(CONTAINS, context()).missing_fields == ("welfare_qualifications",)


def test_contains_needs_at_least_one_code() -> None:
    with pytest.raises(ValueError):
        EXPR.validate_python({"contains": {"user": "x"}, "any_of": []})

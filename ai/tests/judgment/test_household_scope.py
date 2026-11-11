"""세대범위를 온보딩 세대 답·세대원 행에 맞추기(S15P31A303-460)."""

import copy
import json
from pathlib import Path
from typing import Any

import pytest
from pydantic import TypeAdapter

from oinkoink_ai.judgment.context import JudgmentContext
from oinkoink_ai.judgment.contract import DetailRequest
from oinkoink_ai.judgment.evaluate import evaluate_expr
from oinkoink_ai.schema import ExtractionResult
from oinkoink_ai.schema.expr import Expr

FIXTURES = Path(__file__).parents[1] / "fixtures"
PARENT_SCOPE = ("SELF", "PARENT", "STEP_PARENT")
HOUSEHOLD_SCOPE = ("SELF", "SPOUSE", "PARENT", "CHILD", "HOUSEHOLD_MEMBER")
NO_HOUSE = {"cmp": "==", "left": {"member": "owns_house"}, "right": {"const": False}}
EXPR: TypeAdapter[Any] = TypeAdapter(Expr)
ALONE = {"has_co_registered_members": False, "owns_house": False}
REGISTERED = {
    "has_co_registered_members": True,
    "owns_house": False,
    "co_registered_relations": ["PARENT"],
    "co_registered_counts": {"PARENT": 2},
}


def _load(path: str) -> dict:
    return json.loads((FIXTURES / path).read_text(encoding="utf-8"))


def row(relation: str = "PARENT", member_id: str = "1", **facts: Any) -> dict:
    return {"member_id": member_id, "relation": relation, "facts": facts}


def judge(
    facts: dict,
    members: list[dict] | None = None,
    relations: tuple[str, ...] = HOUSEHOLD_SCOPE,
    *,
    where: dict | None = None,
    unknown: tuple[str, ...] = (),
    condition: dict | None = None,
    quantify: str = "all",
    applies_when: dict | None = None,
    unconditioned: tuple[str, ...] = ("SELF",),
    node: dict | None = None,
):
    sample = _load("extraction_samples/jeju-youth-purchase.json")
    scope = copy.deepcopy(sample["household_scope"][0])
    scope["household_scope_id"] = "HS-T"
    conditioned = [r for r in relations if condition and r not in unconditioned]
    scope["members"] = [
        {"relation": r, **({"condition": condition} if r in conditioned else {})} for r in relations
    ]
    scope["applies_when"] = applies_when
    sample["household_scope"] = [scope]
    request = _load("judgment_cases/U4-01.json")["request"]
    request["person"].update(
        facts=facts, members=members or [], unknown_fields=list(unknown), not_applicable_fields=[]
    )
    ctx = JudgmentContext.create(
        ExtractionResult.model_validate(sample), DetailRequest.model_validate(request)
    )
    node = node or {"quantify": quantify, "scope": "HS-T", "where": where or NO_HOUSE}
    return evaluate_expr(EXPR.validate_python(node), ctx)


def test_case_a_missing_rows_do_not_pass() -> None:
    """행이 없고 5-2 「예」, 부모 2명이면 통과가 아니다. 앱에 없는 사람이라 사용자 모름이
    아니다(-662)."""
    outcome = judge(REGISTERED | {"household_member_owns_house": True})
    assert outcome.result == "NEEDS_REVIEW" and outcome.reasons == ("MEMBER_UNLISTED",)


def test_household_no_passes_house_condition_without_rows() -> None:
    """5-2 「아니요」면 행이 없어도 주택을 안다. 막지 않는다."""
    assert judge(REGISTERED | {"household_member_owns_house": False}).result == "MET"


def test_other_condition_is_blocked_by_missing_rows() -> None:
    """주택 말고 다른 칸은 5-2로 알 수 없다."""
    facts = REGISTERED | {"household_member_owns_house": False, "birth_date": "1990-01-01"}
    where = {"cmp": "==", "left": {"member": "birth_date"}, "right": {"const": "1990-01-01"}}
    assert judge(facts, relations=("SELF", "PARENT"), where=where).result == "NEEDS_REVIEW"


def test_case_b_c_rows_are_read_as_before() -> None:
    assert judge(ALONE, [row(owns_house=True)]).result == "NOT_MET"
    missing = judge(ALONE, [row()])
    assert missing.result == "NEEDS_INPUT" and missing.missing_fields == ("1.owns_house",)


def test_case_d_unsupported_field_blocks_without_people() -> None:
    where = {"cmp": "==", "left": {"member": "UNSUPPORTED|alive"}, "right": {"const": True}}
    for quantify in ("all", "any"):
        outcome = judge(ALONE, relations=("CHILD",), where=where, quantify=quantify)
        assert outcome.result == "NEEDS_REVIEW" and outcome.reasons == ("UNSUPPORTED",)


def test_case_d_unsupported_member_condition_blocks_without_people() -> None:
    condition = {"cmp": "==", "left": {"member": "UNSUPPORTED|alive"}, "right": {"const": True}}
    outcome = judge(ALONE, relations=("CHILD",), condition=condition)
    assert outcome.result == "NEEDS_REVIEW" and outcome.reasons == ("UNSUPPORTED",)


def test_case_f_other_row_may_be_step_parent() -> None:
    members = [row(owns_house=False), row("OTHER", "2", owns_house=True)]
    assert judge(ALONE, members, PARENT_SCOPE).result == "NEEDS_REVIEW"


def test_other_row_passes_when_condition_holds_either_way() -> None:
    members = [row(owns_house=False), row("OTHER", "2", owns_house=False)]
    assert judge(ALONE, members, PARENT_SCOPE).result == "MET"


@pytest.mark.parametrize(
    ("answer", "result", "missing"),
    [
        ({"household_member_owns_house": False}, "MET", ()),
        # 같은 등본 행은 묶음 칸을 묻는다(-456 D3)
        (
            {"household_member_owns_house": True},
            "NEEDS_INPUT",
            ("co_registered_parents_owns_house",),
        ),
        ({}, "NEEDS_INPUT", ("household_member_owns_house",)),
    ],
)
def test_same_registry_row_uses_household_answer(answer, result, missing) -> None:
    outcome = judge(ALONE | answer, [row(is_resident_together=True)])
    assert (outcome.result, outcome.missing_fields) == (result, missing)


def test_household_answer_unknown_needs_review() -> None:
    outcome = judge(
        ALONE, [row(is_resident_together=True)], unknown=("household_member_owns_house",)
    )
    assert outcome.result == "NEEDS_REVIEW" and outcome.reasons == ("USER_UNKNOWN",)


def test_own_answer_wins_over_household_answer() -> None:
    member = row(is_resident_together=True, owns_house=True)
    assert judge(ALONE | {"household_member_owns_house": False}, [member]).result == "NOT_MET"


def test_separate_family_is_not_filled() -> None:
    member = row(is_resident_together=False)
    outcome = judge(ALONE | {"household_member_owns_house": False}, [member])
    assert outcome.result == "NEEDS_INPUT" and outcome.missing_fields == ("1.owns_house",)


def test_spouse_uses_household_answer_only_without_own_answer() -> None:
    married = ALONE | {"is_married_or_engaged": True, "household_member_owns_house": False}
    assert judge(married).result == "MET"
    assert judge(married | {"spouse_owns_house": True}).result == "NOT_MET"
    asked = judge(married | {"household_member_owns_house": True})
    assert asked.missing_fields == ("spouse_owns_house",)


def test_counts_unknown_or_other_without_row_are_uncertain() -> None:
    known = REGISTERED | {"household_member_owns_house": True}
    assert judge(known, unknown=("co_registered_counts",)).result == "NEEDS_REVIEW"
    other = known | {"co_registered_relations": ["OTHER"], "co_registered_counts": {}}
    assert judge(other, relations=("SELF", "HOUSEHOLD_MEMBER")).result == "NEEDS_REVIEW"


def test_enough_rows_leave_no_gap() -> None:
    rows = [row(member_id=str(n), is_resident_together=True, owns_house=False) for n in (1, 2)]
    assert judge(REGISTERED | {"household_member_owns_house": True}, rows).result == "MET"


def test_registered_answer_unknown_or_missing() -> None:
    unknown = judge({"owns_house": False}, unknown=("has_co_registered_members",))
    assert unknown.result == "NEEDS_REVIEW"
    missing = judge({"owns_house": False})
    assert missing.result == "NEEDS_INPUT"
    assert "has_co_registered_members" in missing.missing_fields


def test_living_alone_passes_household_scope() -> None:
    """혼자 사는 회원. 세대구성원 범위는 부모에 조건이 없어도 막지 않는다(김제·익산 모양)."""
    assert judge(ALONE).result == "MET"


def test_parent_scope_without_parent_row_is_uncertain() -> None:
    """「본인과 부모」 범위는 등본과 상관없이 부모를 본다."""
    assert judge(ALONE, relations=PARENT_SCOPE).result == "NEEDS_REVIEW"


def test_parent_scope_limited_to_same_registry_does_not_need_row() -> None:
    condition = {"cmp": "==", "left": {"member": "is_resident_together"}, "right": {"const": True}}
    assert judge(ALONE, relations=PARENT_SCOPE, condition=condition).result == "MET"


HEAD = {"cmp": "==", "left": {"user": "is_household_head"}, "right": {"const": True}}


def test_applies_when_met_uses_scope() -> None:
    """세대주일 때 쓰는 범위(-404 정선 청년). 세대주면 범위를 그대로 쓴다."""
    facts = REGISTERED | {"is_household_head": True}
    rows = [row(owns_house=False, is_resident_together=True), row(member_id="2", owns_house=True)]
    assert judge(facts, rows, applies_when=HEAD).result == "NOT_MET"


def test_applies_when_false_is_unsupported() -> None:
    """세대주가 아니면 이 범위를 쓰는 경우가 아니다. 다른 갈래가 쓸 범위라 판정 불가다."""
    outcome = judge(REGISTERED | {"is_household_head": False}, applies_when=HEAD)
    assert outcome.result == "NEEDS_REVIEW" and outcome.reasons == ("UNSUPPORTED",)


def test_applies_when_missing_asks_the_field() -> None:
    """세대주 여부가 빠졌으면 그 칸을 묻는다."""
    outcome = judge(REGISTERED | {"owns_house": False}, applies_when=HEAD)
    assert outcome.result == "NEEDS_INPUT" and outcome.missing_fields == ("is_household_head",)


# ---- 앱에 없는 사람과 사용자 모름(-662) -------------------------------------

TOGETHER = {"cmp": "==", "left": {"member": "is_resident_together"}, "right": {"const": True}}
INCOME_SUM = {
    "cmp": "<=",
    "left": {"agg": "sum", "member": "monthly_income", "scope": "HS-T"},
    "right": {"const": 3000000},
}
MARRIED = ALONE | {"is_married_or_engaged": True, "applicant_monthly_income": 1000000}


def judge_separate_spouse(engaged: bool, node: dict | None = None, **spouse: Any):
    """배우자가 따로 등본에 있는 세대구성원 범위(SH 강북 `NV-SH-311965-1` 모양)."""
    spouse_row = row("SPOUSE", "S1", is_resident_together=False, **spouse)
    return judge(
        MARRIED | {"is_engaged": engaged},
        [spouse_row],
        condition=TOGETHER,
        unconditioned=("SELF", "SPOUSE"),
        node=node,
    )


def test_engaged_partner_registry_is_not_uncertain() -> None:
    """예비신혼부부는 혼인으로 구성될 세대를 본다. 예비배우자 본인의 주택·소득은 그대로 본다."""
    assert judge_separate_spouse(True, owns_house=False).result == "MET"
    assert judge_separate_spouse(True, owns_house=True).result == "NOT_MET"
    assert judge_separate_spouse(True, INCOME_SUM, monthly_income=1500000).result == "MET"
    assert judge_separate_spouse(True, INCOME_SUM, monthly_income=2500000).result == "NOT_MET"


def test_married_spouse_registry_is_member_unlisted() -> None:
    """기혼이면 따로 등재된 배우자 등본의 사람을 앱이 모른다. 사용자 모름이 아니다."""
    for node in (None, INCOME_SUM):
        outcome = judge_separate_spouse(False, node, owns_house=False, monthly_income=0)
        assert outcome.result == "NEEDS_REVIEW" and outcome.reasons == ("MEMBER_UNLISTED",)
        assert outcome.unknown_fields == ()


def test_unlisted_parent_is_not_dropped_from_sum() -> None:
    """「본인과 부모」 합계는 부모 행이 없으면 본인 소득만으로 통과하지 않는다."""
    facts = ALONE | {"applicant_monthly_income": 1000000}
    outcome = judge(facts, relations=PARENT_SCOPE, node=INCOME_SUM)
    assert outcome.result == "NEEDS_REVIEW" and outcome.reasons == ("MEMBER_UNLISTED",)


def test_user_unknown_keeps_field_names() -> None:
    """사용자 모름 자리는 모름 칸을 단다. 합계에서도 빠지지 않고 그 칸의 질문으로 이어진다."""
    facts = {"owns_house": False, "applicant_monthly_income": 1000000}
    registered = judge(facts, unknown=("has_co_registered_members",), node=INCOME_SUM)
    assert (registered.result, registered.reasons) == ("NEEDS_REVIEW", ("USER_UNKNOWN",))
    assert registered.unknown_fields == ("has_co_registered_members",)

    parent = row(monthly_income=1000000) | {"unknown_fields": ["is_resident_together"]}
    together = judge(
        ALONE | {"applicant_monthly_income": 1000000},
        [parent],
        condition=TOGETHER,
        node=INCOME_SUM,
    )
    assert (together.result, together.reasons) == ("NEEDS_REVIEW", ("USER_UNKNOWN",))
    assert together.unknown_fields == ("1.is_resident_together",)

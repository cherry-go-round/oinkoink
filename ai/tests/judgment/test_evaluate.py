"""판정 엔진 조건식 해석(S15P31A303-271)을 U4 정답 10건과 단위 케이스로 검사한다.

샘플 추출은 옛 칸 이름이라 운영과 같게 `replace_legacy_rule_fields`(-414 D1)를 거쳐 읽는다.
단위 케이스의 세대범위는 카탈로그 칸(`is_resident_together`)으로 바꾼 것을 쓴다(-414 D1-2).

U4 정답(182)의 조건마다 결과·사유·대표 사유·근거 조항·counted·순위 묶음이 엔진 결과와 같아야 한다.
빠진 칸·표기 태그는 집합으로 비교한다.
"""

import copy
import json
from datetime import date
from pathlib import Path
from typing import Any

import pytest
from pydantic import TypeAdapter

from oinkoink_ai.judgment import (
    DetailRequest,
    JudgmentContext,
    evaluate_expr,
    evaluate_rule,
    evaluate_track_rules,
    list_used_fields,
)
from oinkoink_ai.judgment.evaluate import ConditionRole
from oinkoink_ai.judgment.legacy_fields import replace_legacy_rule_fields
from oinkoink_ai.schema import ExtractionResult
from oinkoink_ai.schema.expr import Expr
from oinkoink_ai.schema.models import Rule

TESTS_DIR = Path(__file__).parents[1]
CASE_DIR = TESTS_DIR / "fixtures" / "judgment_cases"
SAMPLE_DIR = TESTS_DIR / "fixtures" / "extraction_samples"
CASE_PATHS = sorted(CASE_DIR.glob("*.json"))
EXPR = TypeAdapter(Expr)


def load_json(path: Path) -> dict:
    return json.loads(path.read_text(encoding="utf-8"))


def build_case_input(case: dict) -> dict:
    """바탕 샘플에 patch를 입힌 판정 입력. test_cases.py(182)와 같은 규칙이다.
    테스트 파일끼리 import하지 않는 구성(--import-mode=importlib)이라 여기에도 둔다."""
    sample = copy.deepcopy(load_json(SAMPLE_DIR / f"{case['base']}.json"))
    for kind, ops in case["patch"].items():
        key = f"{kind}_id"
        rows = [r for r in sample.get(kind, []) if r[key] not in ops.get("remove", [])]
        for new in ops.get("replace", []):
            rows[[r[key] for r in rows].index(new[key])] = new
        sample[kind] = rows + ops.get("add", [])
    return sample


def read_extraction(sample: dict) -> ExtractionResult:
    """옛 칸 이름 샘플을 운영(`judge()`)과 같게 카탈로그 이름으로 읽는다(-414 D1)."""
    return replace_legacy_rule_fields(ExtractionResult.model_validate(sample))


def build_context(case: dict) -> JudgmentContext:
    extraction = read_extraction(build_case_input(case))
    return JudgmentContext.create(extraction, DetailRequest.model_validate(case["request"]))


# ---- U4 정답 --------------------------------------------------------------


@pytest.mark.parametrize("path", CASE_PATHS, ids=[p.stem for p in CASE_PATHS])
def test_conditions_match_u4_answers(path: Path) -> None:
    case = load_json(path)
    ctx = build_context(case)
    for track in case["expected"]["tracks"]:
        evaluations = evaluate_track_rules(ctx, track["apply_track_id"])
        expected = {c["rule_id"]: c for c in track["conditions"]}
        assert [e.rule_id for e in evaluations] == list(expected)
        for e in evaluations:
            c = expected[e.rule_id]
            scope_unit = e.rule.scope_unit.model_dump() if e.rule.scope_unit else None
            actual = {
                "result": e.result,
                "reasons": list(e.reasons),
                "main_reason": e.main_reason,
                "evidence_clause_ids": e.evidence_clause_ids,
                "counted": e.counted,
                "scope_unit": scope_unit,
                "missing_fields": set(e.missing_fields),
                "tags": set(e.tags),
            }
            answer = {key: c[key] for key in actual} | {
                "missing_fields": set(c["missing_fields"]),
                "tags": set(c["tags"]),
            }
            assert actual == answer, e.rule_id


# ---- 단위 케이스 ----------------------------------------------------------
# 제주 청년매입(U4-01 요청)을 바탕으로 사람 정보·조건식만 바꿔 본다

BASE_CASE = load_json(CASE_DIR / "U4-01.json")
# 세대범위 구성원 조건을 카탈로그 칸으로 바꾼 샘플. 원래 조건의 옛 칸(`alive` 등)은 판정 불가다
RESIDENT = {"cmp": "==", "left": {"member": "is_resident_together"}, "right": {"const": True}}
# 미등록 규칙의 자리 조건(-415 ALWAYS_TRUE)
ALWAYS = {"cmp": "==", "left": {"const": True}, "right": {"const": True}}


def build_catalog_sample() -> dict:
    sample = build_case_input(BASE_CASE)
    for scope in sample["household_scope"]:
        for spec in scope["members"]:
            if spec["relation"] != "SELF":
                spec["condition"] = copy.deepcopy(RESIDENT)
    return sample


def make_context(
    facts: dict[str, Any] | None = None,
    members: list[dict] | None = None,
    extra: dict[str, Any] | None = None,
    sample: dict | None = None,
) -> JudgmentContext:
    request = copy.deepcopy(BASE_CASE["request"])
    if facts is not None:
        request["person"]["facts"] = {"has_co_registered_members": False} | facts
    if members is not None:
        request["person"]["members"] = members
    request.update(extra or {})
    extraction = read_extraction(sample or build_catalog_sample())
    return JudgmentContext.create(extraction, DetailRequest.model_validate(request))


def run(
    expr: dict, ctx: JudgmentContext | None = None, role: ConditionRole = "REQUIREMENT"
) -> tuple[str, tuple, tuple]:
    outcome = evaluate_expr(EXPR.validate_python(expr), ctx or make_context(), role)
    return outcome.result, outcome.reasons, outcome.missing_fields


def cmp(left: dict, op: str, right: dict) -> dict:
    return {"cmp": op, "left": left, "right": right}


def user(name: str) -> dict:
    return {"user": name}


def const(value: Any, unit: str | None = None) -> dict:
    return {"const": value} | ({"unit": unit} if unit else {})


def parent(member_id: str, **facts: Any) -> dict:
    return {
        "member_id": member_id,
        "relation": "PARENT",
        "facts": {"is_resident_together": True} | facts,
    }


TRUE = cmp(const(1), "==", const(1))
FALSE = cmp(const(1), "==", const(2))
MISSING = cmp(user("no_such_field"), "==", const(1))


def test_all_any_not_follow_d1() -> None:
    assert run({"all": [TRUE, MISSING, FALSE]})[0] == "NOT_MET"
    assert run({"all": [TRUE, MISSING]}) == ("NEEDS_INPUT", ("FIELD_MISSING",), ("no_such_field",))
    assert run({"any": [FALSE, MISSING, TRUE]})[0] == "MET"
    assert run({"any": [FALSE, MISSING]})[0] == "NEEDS_INPUT"
    assert run({"not": TRUE})[0] == "NOT_MET"
    assert run({"not": MISSING})[0] == "NEEDS_INPUT"


def test_spouse_subscription_without_material_passes_with_own_account() -> None:
    """542: 배우자 칸은 묻지 않는 칸이라 본인 통장이 있으면 통과, 없으면 확인 필요다."""
    own = cmp(user("has_subscription_account"), "==", const(True))
    spouse = cmp(user("spouse_has_subscription_account"), "==", const(True))
    condition = {"any": [own, spouse]}

    assert run(condition, make_context(facts={"has_subscription_account": True}))[0] == "MET"
    no_account = run(condition, make_context(facts={"has_subscription_account": False}))
    assert no_account[0] == "NEEDS_REVIEW" and no_account[2] == ()


def test_missing_wins_over_unknown_in_one_comparison() -> None:
    """빠짐 → NEEDS_INPUT, 모름 → NEEDS_REVIEW, 둘 다면 빠짐(D2). 0은 값이다."""
    base = make_context(facts={"n": 0})
    request = base.request.model_copy(deep=True)
    request.person.unknown_fields = ["owns_house"]
    ctx = JudgmentContext.create(base.extraction, request)
    assert run(cmp(user("owns_house"), "==", user("no_such_field")), ctx)[0] == "NEEDS_INPUT"
    assert run(cmp(user("owns_house"), "==", const(False)), ctx) == (
        "NEEDS_REVIEW",
        ("USER_UNKNOWN",),
        (),
    )
    assert run(cmp(user("n"), "==", const(0)), ctx)[0] == "MET"


def test_between_in_context_selected_points_selected() -> None:
    ctx = make_context(
        facts={"n": 5, "kind": "A"},
        extra={"selected": {"house_type": "59A"}, "points_selected": ["POINTS_X"]},
    )
    assert run({"between": user("n"), "min": const(5), "max": const(7)}, ctx)[0] == "MET"
    assert run({"in": user("kind"), "set": ["B", "C"]}, ctx)[0] == "NOT_MET"
    assert run(cmp({"context": "apply_date"}, "==", const("2026-10-20")), ctx)[0] == "MET"
    assert run(cmp({"selected": "house_type"}, "==", const("59A")), ctx)[0] == "MET"
    assert run(cmp({"selected": "recruit_unit"}, "==", const("X")), ctx)[1:] == (
        ("FIELD_MISSING",),
        ("recruit_unit",),
    )
    assert run(cmp({"points_selected": "POINTS_X"}, "==", const(True)), ctx)[0] == "MET"


def test_age_counts_birthday() -> None:
    """만 나이는 생일이 지났는지까지 본다(D6). 공고일은 제주 샘플 2026-10-02다."""
    age = {
        "date_diff": {"from": user("birth_date"), "to": {"notice": "notice_date"}, "unit": "years"}
    }
    before = make_context(facts={"birth_date": "1996-10-03"})
    on = make_context(facts={"birth_date": "1996-10-02"})
    assert make_context().notice_version.notice_date == date(2026, 10, 2)
    assert run(cmp(age, "<", const(30, "years")), before)[0] == "MET"
    assert run(cmp(age, "<", const(30, "years")), on)[0] == "NOT_MET"


def test_period_within_is_before_full_years() -> None:
    """「N년·N개월 이내」는 date_diff < N(만 N년이 되기 전)이다(-308). 공고일 2026-10-02 기준으로
    졸업 2년 이내 = 2024-10-03 이후 졸업. 공고 예시 「2019.4.22. 이후 혼인」과 같은 계산이다."""

    def within(field_date: str, n: int, unit: str = "years") -> str:
        ctx = make_context(facts={"graduation_date": field_date})
        diff = {
            "date_diff": {
                "from": user("graduation_date"),
                "to": {"notice": "notice_date"},
                "unit": unit,
            }
        }
        return run(cmp(diff, "<", const(n, unit)), ctx)[0]

    assert within("2024-10-03", 2) == "MET"  # 하루 짧음
    assert within("2024-10-02", 2) == "NOT_MET"  # 정확히 2년
    assert within("2026-04-03", 6, "months") == "MET"
    assert within("2026-04-02", 6, "months") == "NOT_MET"


def test_period_from_leap_day() -> None:
    """2월 29일에 시작한 7년: 2027-02-28은 이내(달력으로 2020-02-28보다 뒤), 2027-03-01은 아니다."""
    ctx = make_context(facts={"graduation_date": "2020-02-29"})

    def years_to(end: str) -> str:
        diff = {
            "date_diff": {
                "from": user("graduation_date"),
                "to": const(end),
                "unit": "years",
            }
        }
        return run(cmp(diff, "<", const(7, "years")), ctx)[0]

    assert years_to("2027-02-28") == "MET"
    assert years_to("2027-03-01") == "NOT_MET"


def test_sum_lists_every_missing_member() -> None:
    """합계에 빠진 세대원이 있으면 빠진 칸을 모두 적는다(D3 1차). 따로 사는 가족은 행 칸이다."""
    ctx = make_context(
        facts={"applicant_monthly_income": 1},
        members=[separate_parent("M1"), separate_parent("M2", monthly_income=1)],
    )
    assert run(PARENT_INCOME_AT_MOST_10, _any_scope(ctx)) == (
        "NEEDS_INPUT",
        ("FIELD_MISSING",),
        ("M1.monthly_income",),
    )


PARENT_INCOME_AT_MOST_10 = cmp(
    {"agg": "sum", "member": "monthly_income", "scope": "HS-M08-self-parents"},
    "<=",
    const(10),
)


def separate_parent(member_id: str, **facts: Any) -> dict:
    return {
        "member_id": member_id,
        "relation": "PARENT",
        "facts": {"is_resident_together": False} | facts,
    }


def _any_scope(ctx: JudgmentContext) -> JudgmentContext:
    """구성원 조건이 같은 등본만 보는 견본이라, 따로 사는 부모도 넣도록 조건을 뺀 맥락."""
    sample = build_catalog_sample()
    for scope in sample["household_scope"]:
        for spec in scope["members"]:
            spec.pop("condition", None)
    return JudgmentContext.create(read_extraction(sample), ctx.request)


def test_together_value_is_added_once() -> None:
    """같은 등본 부모 둘은 묶음 값 하나로 한 번만 더한다(-456 D1)."""
    two = [parent("M1"), parent("M2")]
    ctx = make_context(
        facts={"applicant_monthly_income": 4, "co_registered_parents_monthly_income": 6},
        members=two,
    )
    assert run(PARENT_INCOME_AT_MOST_10, ctx)[0] == "MET"
    ctx = make_context(
        facts={"applicant_monthly_income": 5, "co_registered_parents_monthly_income": 6},
        members=two,
    )
    assert run(PARENT_INCOME_AT_MOST_10, ctx)[0] == "NOT_MET"


def test_together_missing_asks_group_field_once() -> None:
    ctx = make_context(facts={"applicant_monthly_income": 1}, members=[parent("M1"), parent("M2")])
    assert run(PARENT_INCOME_AT_MOST_10, ctx) == (
        "NEEDS_INPUT",
        ("FIELD_MISSING",),
        ("co_registered_parents_monthly_income",),
    )


def test_separate_parent_adds_to_together_value() -> None:
    ctx = make_context(
        facts={"applicant_monthly_income": 0, "co_registered_parents_monthly_income": 6},
        members=[parent("M1"), separate_parent("M2", monthly_income=4)],
    )
    assert run(PARENT_INCOME_AT_MOST_10, _any_scope(ctx))[0] == "MET"
    ctx = make_context(
        facts={"applicant_monthly_income": 0, "co_registered_parents_monthly_income": 6},
        members=[parent("M1"), separate_parent("M2", monthly_income=5)],
    )
    assert run(PARENT_INCOME_AT_MOST_10, _any_scope(ctx))[0] == "NOT_MET"


@pytest.mark.parametrize(("together", "result"), [(6, "NEEDS_REVIEW"), (0, "MET")])
def test_scope_with_part_of_together_cannot_split(together: int, result: str) -> None:
    """세대범위가 같은 등본 부모 중 일부만 넣으면 묶음 값을 나눌 수 없다. 0원이면 그대로 맞다."""
    sample = build_catalog_sample()
    older = cmp({"member": "birth_date"}, "<=", const("1960-01-01"))
    for scope in sample["household_scope"]:
        if scope["household_scope_id"] == "HS-M08-self-parents":
            for spec in scope["members"]:
                if spec["relation"] == "PARENT":
                    spec["condition"] = {"all": [RESIDENT, older]}
    ctx = make_context(
        facts={"applicant_monthly_income": 1, "co_registered_parents_monthly_income": together},
        members=[parent("M1", birth_date="1955-01-01"), parent("M2", birth_date="1965-01-01")],
        sample=sample,
    )
    assert run(PARENT_INCOME_AT_MOST_10, ctx)[0] == result


@pytest.mark.parametrize(
    ("facts", "result", "missing"),
    [
        ({"household_member_owns_house": False}, "MET", ()),
        (
            {"household_member_owns_house": True},
            "NEEDS_INPUT",
            ("co_registered_parents_owns_house",),
        ),
        (
            {"household_member_owns_house": True, "co_registered_parents_owns_house": True},
            "NOT_MET",
            (),
        ),
        (
            {"household_member_owns_house": True, "co_registered_parents_owns_house": False},
            "MET",
            (),
        ),
    ],
)
def test_together_house_for_every_parent(facts: dict, result: str, missing: tuple) -> None:
    """부모 묶음 주택: 5-2 「아니요」면 없음, 「예」면 묶음 칸을 묻는다(-456 D3, -460)."""
    expr = {
        "quantify": "all",
        "scope": "HS-M08-self-parents",
        "where": cmp({"member": "owns_house"}, "==", const(False)),
    }
    ctx = make_context(facts={"owns_house": False} | facts, members=[parent("M1"), parent("M2")])
    outcome = run(expr, ctx)
    assert (outcome[0], outcome[2]) == (result, missing)


def test_together_amount_is_not_one_persons_value() -> None:
    """한정자에서 금액은 한 사람 값이 아니라 판정 불가다. 부모 한 분이면 그 분 값이다."""
    expr = {
        "quantify": "all",
        "scope": "HS-M08-self-parents",
        "where": cmp({"member": "monthly_income"}, "<=", const(5)),
    }
    facts = {"applicant_monthly_income": 0, "co_registered_parents_monthly_income": 3}
    assert run(expr, make_context(facts=facts, members=[parent("M1"), parent("M2")]))[0] == (
        "NEEDS_REVIEW"
    )
    assert run(expr, make_context(facts=facts, members=[parent("M1")]))[0] == "MET"


def test_own_row_value_wins_over_together() -> None:
    ctx = make_context(
        facts={"applicant_monthly_income": 1, "co_registered_parents_monthly_income": 100},
        members=[parent("M1", monthly_income=2)],
    )
    assert run(PARENT_INCOME_AT_MOST_10, ctx)[0] == "MET"


def test_member_condition_missing_makes_member_uncertain() -> None:
    """구성원 조건 칸이 빠지면 포함 여부 모름 → 그 칸을 묻는다(D4). 결과를 못 바꾸면 묻지 않는다."""
    m1 = parent("M1", owns_house=True)
    del m1["facts"]["is_resident_together"]
    ctx = make_context(members=[m1])
    owns = {
        "quantify": "all",
        "scope": "HS-M08-parents",
        "where": cmp({"member": "owns_house"}, "==", const(False)),
    }
    assert run(owns, ctx) == ("NEEDS_INPUT", ("FIELD_MISSING",), ("M1.is_resident_together",))
    m1["facts"]["owns_house"] = False
    assert run(owns, make_context(members=[m1]))[0] == "MET"


def test_empty_scope_and_not_applicable() -> None:
    """세대원 0명: all → MET, any → NOT_MET. 세대범위만 읽는 규칙은 해당 없음(D5)."""
    ctx = make_context(members=[])
    where = cmp({"member": "owns_house"}, "==", const(False))
    assert run({"quantify": "all", "scope": "HS-M08-parents", "where": where}, ctx)[0] == "MET"
    assert run({"quantify": "any", "scope": "HS-M08-parents", "where": where}, ctx)[0] == "NOT_MET"
    rule = next(r for r in ctx.extraction.rule if r.rule_id == "R-M08-12")
    assert evaluate_rule(rule, ctx).result == "NOT_APPLICABLE"
    # 판정 불가 칸(세대원 수급)을 읽으면 사람이 없어도 판정 불가다(-460)
    rule = next(r for r in ctx.extraction.rule if r.rule_id == "R-M08-05")
    assert evaluate_rule(rule, ctx).result == "NEEDS_REVIEW"


def test_lookup_out_of_table_and_unit_mismatch_are_unsupported() -> None:
    lookup = {"lookup": "LT-M08-income100", "key": {"household_size": const(9)}}
    assert run(cmp(const(1), "<=", lookup)) == ("NEEDS_REVIEW", ("UNSUPPORTED",), ())
    lookup["key"]["household_size"] = const(3)
    assert run(cmp(const(8168429), "<=", lookup))[0] == "MET"
    assert run(cmp(const(1, "KRW"), "<=", lookup))[1] == ("UNSUPPORTED",)
    lookup["key"]["household_size"] = user("no_such_field")
    assert run(cmp(const(1), "<=", lookup))[0] == "NEEDS_INPUT"


def test_lookup_bool_axis_uses_json_spelling() -> None:
    """542: 예·아니오 축(맞벌이 등)의 칸 키는 "true"·"false"다. Python 표기로 찾으면 칸이 없다."""
    base = make_context(facts={"has_dual_income": True})
    first = base.extraction.lookup_table[0]
    table = type(first).model_validate(
        first.model_dump()
        | {
            "lookup_table_id": "LT-dual",
            "axes": [
                {"name": "household_size", "values": [2]},
                {"name": "dual_income", "values": ["false", "true"]},
            ],
            "cells": {"2|false": 6452897, "2|true": 7626151},
        }
    )
    extraction = base.extraction.model_copy(
        update={"lookup_table": [*base.extraction.lookup_table, table]}
    )
    ctx = JudgmentContext.create(extraction, base.request)
    lookup = {
        "lookup": "LT-dual",
        "key": {"household_size": const(2), "dual_income": user("has_dual_income")},
    }
    assert run(cmp(const(7000000), "<=", lookup), ctx)[0] == "MET"


def test_unit_attr_and_doc_state_are_unsupported() -> None:
    assert run(cmp({"unit_attr": "gu"}, "==", const("x")))[1] == ("UNSUPPORTED",)
    assert run(cmp({"doc_state": "DR-1"}, "==", const("x")))[1] == ("UNSUPPORTED",)


def _jeju_rule(rule_id: str, **changes: Any) -> dict:
    extraction = read_extraction(build_case_input(BASE_CASE))
    rule = next(r for r in extraction.rule if r.rule_id == rule_id)
    return rule.model_dump(mode="json", by_alias=True) | changes


def test_certainty_needs_review_blocks_met() -> None:
    """확정도 NEEDS_REVIEW 규칙은 MET을 내지 않는다(D12). 사유는 원문 해석 불확실(180)."""
    rule = Rule.model_validate(_jeju_rule("R-M08-03", certainty="NEEDS_REVIEW"))
    e = evaluate_rule(rule, make_context())
    assert (e.result, e.reasons, e.main_reason) == (
        "NEEDS_REVIEW",
        ("CLAUSE_UNCERTAIN",),
        "CLAUSE_UNCERTAIN",
    )


def test_unresolved_rule_keeps_no_evidence() -> None:
    """검증 실패(근거가 원문에 없음)는 확정도와 상관없이 NO_EVIDENCE 그대로다(본래 뜻, 180)."""
    rule = Rule.model_validate(
        _jeju_rule(
            "R-M08-03",
            certainty="NEEDS_REVIEW",
            validation_status="UNRESOLVED",
            failure_reasons=["NO_EVIDENCE"],
        )
    )
    e = evaluate_rule(rule, make_context())
    assert (e.result, e.reasons) == ("NEEDS_REVIEW", ("NO_EVIDENCE",))


@pytest.mark.parametrize("kind", ["CANNOT_APPLY", "VOID"])
def test_blocking_self_check_is_direct_check(kind: str) -> None:
    """재추출 전 막는 자가 확인 규칙(외국인입니까? 등)은 직접 확인할 사항이다(-392 D1).
    계산하지 않고 종합에서 뺀다. 칼럼이 없다."""
    rule = Rule.model_validate(_jeju_rule("R-M08-04", effect=_effect(kind)))
    e = evaluate_rule(rule, make_context())
    assert (e.result, e.reasons, e.counted, e.is_direct_check) == (
        "NEEDS_REVIEW",
        ("DIRECT_CHECK",),
        False,
        True,
    )
    assert e.classification.columns == ()


def test_passing_self_check_is_unsupported() -> None:
    """통과 조건형 자가 확인 규칙(성년자입니까? 등)은 질문 없이 충족을 가정할 수 없어
    확인 필요다(D1)."""
    rule = Rule.model_validate(_jeju_rule("R-M08-04", effect=_effect("ELIGIBLE")))
    e = evaluate_rule(rule, make_context())
    assert (e.result, e.reasons, e.counted) == ("NEEDS_REVIEW", ("UNSUPPORTED",), True)


# ---- 효과·칸 읽기(233) ------------------------------------------------------


def _effect(kind: str) -> dict:
    return {"kind": kind, "value": None, "formula": None}


@pytest.mark.parametrize("kind", ["CANNOT_APPLY", "VOID"])
def test_blocking_effect_turns_true_condition_into_not_met(kind: str) -> None:
    """금지 효과는 조건(금지 상태)이 참이면 막힘(NOT_MET), 거짓이면 통과(MET)다."""
    married = cmp(user("is_married_or_engaged"), "==", const(True))
    rule = Rule.model_validate(_jeju_rule("R-M08-02", effect=_effect(kind), condition=married))
    assert evaluate_rule(rule, make_context(facts={"is_married_or_engaged": False})).result == "MET"
    assert (
        evaluate_rule(rule, make_context(facts={"is_married_or_engaged": True})).result == "NOT_MET"
    )
    assert evaluate_rule(rule, make_context(facts={})).result == "NEEDS_INPUT"


def test_certainty_overlay_applies_after_effect() -> None:
    """확정도 NEEDS_REVIEW 금지 규칙은 통과(MET)를 확인 필요로 덮고 막힘은 그대로 둔다(D12)."""
    married = cmp(user("is_married_or_engaged"), "==", const(True))
    rule = Rule.model_validate(
        _jeju_rule(
            "R-M08-02", effect=_effect("CANNOT_APPLY"), certainty="NEEDS_REVIEW", condition=married
        )
    )
    e = evaluate_rule(rule, make_context(facts={"is_married_or_engaged": False}))
    assert (e.result, e.reasons) == ("NEEDS_REVIEW", ("CLAUSE_UNCERTAIN",))
    assert (
        evaluate_rule(rule, make_context(facts={"is_married_or_engaged": True})).result == "NOT_MET"
    )


def test_conflict_group_compares_results_after_effect() -> None:
    """통과 조건 「미혼」(참)과 신청 불가 「기혼」(거짓)은 같은 결과(MET)다(D11)."""
    sample = build_case_input(BASE_CASE)
    allowed = next(r for r in sample["rule"] if r["rule_id"] == "R-M08-02")
    allowed["conflict_group"] = "CG-1"
    allowed["condition"] = cmp(user("is_married_or_engaged"), "==", const(False))
    banned = copy.deepcopy(allowed) | {
        "rule_id": "R-M08-91",
        "source_order": 91,
        "effect": _effect("CANNOT_APPLY"),
        "condition": cmp(user("is_married_or_engaged"), "==", const(True)),
    }
    sample["rule"].append(banned)
    ctx = make_context(sample=sample, facts={"is_married_or_engaged": False})
    pair = [
        e
        for e in evaluate_track_rules(ctx, allowed["apply_track_id"])
        if e.rule.conflict_group == "CG-1"
    ]
    assert [e.result for e in pair] == ["MET", "MET"]
    assert all("CONFLICT_SAME_RESULT" in e.tags for e in pair)


@pytest.mark.parametrize("kind", ["NOT_SELECTABLE", "OTHER"])
def test_undefined_effects_are_unsupported(kind: str) -> None:
    rule = Rule.model_validate(_jeju_rule("R-M08-02", effect=_effect(kind)))
    e = evaluate_rule(rule, make_context())
    assert (e.result, e.reasons) == ("NEEDS_REVIEW", ("UNSUPPORTED",))


def test_self_in_scope_reads_own_house_field() -> None:
    """세대범위의 본인은 세대원 칸 이름으로 본인 칸을 읽는다(170 원인 A, -414). 주택은 이름이 같고
    (`owns_house`), 소득은 본인 칸 `applicant_monthly_income`이다."""
    where = cmp({"member": "owns_house"}, "==", const(False))
    owns = {"quantify": "all", "scope": "HS-M08-self-parents", "where": where}
    parents = [parent("M1", owns_house=False)]
    assert run(owns, make_context(facts={"owns_house": False}, members=parents))[0] == "MET"
    assert run(owns, make_context(facts={"owns_house": True}, members=parents))[0] == "NOT_MET"
    missing = run(owns, make_context(facts={}, members=parents))
    assert missing == ("NEEDS_INPUT", ("FIELD_MISSING",), ("owns_house",))
    income = {"agg": "sum", "member": "monthly_income", "scope": "HS-M08-self-parents"}
    parents = [parent("M1", monthly_income=2)]
    ctx = make_context(facts={"applicant_monthly_income": 1}, members=parents)
    assert run(cmp(income, "==", const(3)), ctx)[0] == "MET"


def test_member_relation_reads_contract_relation() -> None:
    """세대원 조건의 relation은 사실 칸이 아니라 members[].relation이다(170 원인 H)."""
    where = cmp({"member": "relation"}, "==", const("PARENT"))
    expr = {"quantify": "any", "scope": "HS-M08-parents", "where": where}
    assert run(expr, make_context(members=[parent("M1")]))[0] == "MET"


def test_apply_date_base_date_tags_today_apply() -> None:
    rule = Rule.model_validate(_jeju_rule("R-M08-03", base_date={"context": "apply_date"}))
    assert "TODAY_APPLY" in evaluate_rule(rule, make_context()).tags


def test_renew_rule_is_not_counted() -> None:
    """재계약 규칙은 신청 판정 종합에 넣지 않는다. 조건 결과는 그대로 보여 준다(448)."""
    rule = Rule.model_validate(_jeju_rule("R-M08-03", stage="RENEW"))
    assert evaluate_rule(rule, make_context()).counted is False


def test_conflict_with_missing_answer_waits_for_input() -> None:
    """익산 무주택 완화(448): 소유자라도 완화 조건의 칸을 받기 전에는 탈락시키지 않는다."""
    sample = build_case_input(BASE_CASE)
    relaxed = next(r for r in sample["rule"] if r["rule_id"] == "R-M08-02")
    relaxed["conflict_group"] = "CG-1"
    relaxed["condition"] = cmp(user("has_children"), "==", const(True))
    owner = copy.deepcopy(next(r for r in sample["rule"] if r["rule_id"] == "R-M08-03"))
    owner |= {"rule_id": "R-M08-90", "source_order": 90, "conflict_group": "CG-1"}
    owner["condition"] = FALSE
    sample["rule"].append(owner)
    track = relaxed["apply_track_id"]

    def pair(facts: dict[str, bool]) -> list:
        evaluations = evaluate_track_rules(make_context(sample=sample, facts=facts), track)
        return [e for e in evaluations if e.rule.conflict_group == "CG-1"]

    waiting = pair({})
    assert [e.result for e in waiting] == ["NEEDS_INPUT", "NEEDS_INPUT"]
    assert waiting[1].reasons == waiting[0].reasons
    # 칸을 받으면 지금 규칙대로 풀린다
    assert {e.result for e in pair({"has_children": False})} == {"NOT_MET"}
    assert {e.reasons for e in pair({"has_children": True})} == {("CLAUSE_CONFLICT",)}


def test_conflict_with_different_results_needs_review() -> None:
    """같은 충돌 묶음의 확정 결과가 다르면 모두 NEEDS_REVIEW(D11).
    기준일 후보끼리면 BASE_DATE_UNKNOWN(D7)."""
    sample = build_case_input(BASE_CASE)
    age = next(r for r in sample["rule"] if r["rule_id"] == "R-M08-03")
    age["conflict_group"] = "CG-1"
    other = copy.deepcopy(age) | {"rule_id": "R-M08-90", "source_order": 90}
    other["condition"] = FALSE
    sample["rule"].append(other)
    evaluations = evaluate_track_rules(make_context(sample=sample), age["apply_track_id"])
    pair = [e for e in evaluations if e.rule.conflict_group == "CG-1"]
    assert [(e.result, e.reasons) for e in pair] == [("NEEDS_REVIEW", ("CLAUSE_CONFLICT",))] * 2

    other["base_date"] = {"const": "2000-01-01"}
    evaluations = evaluate_track_rules(make_context(sample=sample), age["apply_track_id"])
    pair = [e for e in evaluations if e.rule.conflict_group == "CG-1"]
    assert [e.reasons for e in pair] == [("BASE_DATE_UNKNOWN",)] * 2

    # 결과가 같으면 CONFLICT_SAME_RESULT
    other["condition"] = copy.deepcopy(age["condition"])
    evaluations = evaluate_track_rules(make_context(sample=sample), age["apply_track_id"])
    pair = [e for e in evaluations if e.rule.conflict_group == "CG-1"]
    assert [(e.result, "CONFLICT_SAME_RESULT" in e.tags) for e in pair] == [("MET", True)] * 2


def test_list_used_fields() -> None:
    """쓴 칸은 카탈로그 이름이다. 판정 불가 옛 칸(세대원 수급)은 내지 않는다(-414 D1)."""
    rule = next(r for r in make_context().extraction.rule if r.rule_id == "R-M08-05")
    assert list_used_fields(rule.condition) == [
        "is_basic_livelihood_recipient",
        "is_resident_together",
        "birth_date",
    ]


# ---- 카탈로그 입력(-414) ----------------------------------------------------


def scoped_context(
    members: list[tuple[str, dict | None]],
    facts: dict[str, Any] | None = None,
    people: list[dict] | None = None,
    **person: Any,
) -> JudgmentContext:
    """세대범위 `HS-T` 하나를 더한 맥락. members는 (관계, 구성원 조건)이다."""
    sample = build_catalog_sample()
    scope = copy.deepcopy(sample["household_scope"][0])
    scope |= {
        "household_scope_id": "HS-T",
        "natural_key": "HS-T",
        "members": [{"relation": r, "condition": c} for r, c in members],
    }
    sample["household_scope"].append(scope)
    ctx = make_context(facts=facts, members=people, sample=sample)
    if not person:
        return ctx
    request = ctx.request.model_copy(deep=True)
    request.person = request.person.model_copy(update=person)
    return JudgmentContext.create(ctx.extraction, request)


def test_not_applicable_field_does_not_block() -> None:
    """앞 답 때문에 묻지 않은 칸(해당 없음)을 읽는 비교는 NOT_APPLICABLE이고, 묶음에서 빠져
    종합을 막지 않는다(-270 D5, -414 D5). 예: 주택 처분 이력 없음 → 처분일 조건."""
    ctx = scoped_context(
        [("SELF", None)],
        facts={"owns_house": False},
        not_applicable_fields=["last_house_disposal_date"],
    )
    disposal = cmp(user("last_house_disposal_date"), "<", const("2020-01-01"))
    assert run(disposal, ctx) == ("NOT_APPLICABLE", (), ())
    assert run({"all": [cmp(user("owns_house"), "==", const(False)), disposal]}, ctx)[0] == "MET"
    # 같은 칸이 키 없음(미입력)이면 묻고, 모름이면 확인 필요다
    assert run(disposal, scoped_context([("SELF", None)], facts={}))[0] == "NEEDS_INPUT"
    unknown = scoped_context(
        [("SELF", None)], facts={}, unknown_fields=["last_house_disposal_date"]
    )
    assert run(disposal, unknown)[0] == "NEEDS_REVIEW"


# 국민임대 최근 1년 이내 계약(평택송화 B13-31 모양, -678). 제주 샘플 공고일은 2026-10-02다
RECENT_CONTRACT = cmp(
    {
        "date_diff": {
            "from": user("last_national_rental_contract_date"),
            "to": {"notice": "notice_date"},
            "unit": "years",
        }
    },
    "<",
    const(1),
)
NO_MOVE_REASON = cmp(user("rental_move_reason"), "==", const("NONE"))
CONTRACT_AND_NO_REASON = {"all": [RECENT_CONTRACT, NO_MOVE_REASON]}


def never_contracted(facts: dict[str, Any] | None = None) -> JudgmentContext:
    """「국민임대를 계약한 적이 있나요?」 「없어요」라 계약일이 해당 없음인 사람."""
    return scoped_context(
        [("SELF", None)],
        facts=facts or {},
        not_applicable_fields=["last_national_rental_contract_date"],
    )


def test_trigger_all_with_not_applicable_does_not_fire() -> None:
    """켜는 쪽(가점·감점·금지 효과) all은 해당 없음이 묶음을 해당 없음(켜지지 않음)으로 만든다
    (-678 D1). 계약한 적 없는 사람에게 「1년 이내 계약」은 참일 수 없다."""
    ctx = never_contracted({"rental_move_reason": "NONE"})
    assert run(CONTRACT_AND_NO_REASON, ctx, "TRIGGER") == ("NOT_APPLICABLE", (), ())
    # 요건 쪽은 지금처럼 빼고 본다(-414 D5)
    assert run(CONTRACT_AND_NO_REASON, ctx)[0] == "MET"
    # 해당 없음이 입력 필요보다 앞이라 감점 배제 사유를 묻지 않는다
    assert run(CONTRACT_AND_NO_REASON, never_contracted(), "TRIGGER") == ("NOT_APPLICABLE", (), ())
    # 충족 안 됨이 있으면 그것을 낸다(둘 다 켜지지 않음)
    reason = never_contracted({"rental_move_reason": "CHILDBIRTH"})
    assert run(CONTRACT_AND_NO_REASON, reason, "TRIGGER")[0] == "NOT_MET"
    # 계약일이 있으면 지금과 같다
    recent = make_context(
        facts={"last_national_rental_contract_date": "2026-03-01", "rental_move_reason": "NONE"}
    )
    assert run(CONTRACT_AND_NO_REASON, recent, "TRIGGER")[0] == "MET"


def test_trigger_any_still_skips_not_applicable() -> None:
    """켜는 쪽 any는 지금처럼 해당 없음을 빼고 본다. 빼면 「참 아님」으로 본 것과 같다(-678 D1)."""
    ctx = never_contracted({"rental_move_reason": "NONE"})
    assert run({"any": [RECENT_CONTRACT, NO_MOVE_REASON]}, ctx, "TRIGGER")[0] == "MET"
    assert run({"any": [RECENT_CONTRACT, FALSE]}, ctx, "TRIGGER")[0] == "NOT_MET"
    assert run({"any": [RECENT_CONTRACT]}, ctx, "TRIGGER")[0] == "NOT_APPLICABLE"


def test_requirement_not_reads_inner_as_trigger() -> None:
    """요건 「not(1년 이내 계약 + 사유 없음)」은 뜻이 뒤집혀 안쪽이 켜는 쪽이다(-678 D1). 계약한 적
    없는 사람을 막지 않는다. 전에는 안쪽 all이 해당 없음을 빼고 충족이 되어 막혔다."""
    ctx = never_contracted({"rental_move_reason": "NONE"})
    assert run({"not": CONTRACT_AND_NO_REASON}, ctx) == ("NOT_APPLICABLE", (), ())
    recent = make_context(
        facts={"last_national_rental_contract_date": "2026-03-01", "rental_move_reason": "NONE"}
    )
    assert run({"not": CONTRACT_AND_NO_REASON}, recent)[0] == "NOT_MET"


@pytest.mark.parametrize("kind", ["CANNOT_APPLY", "VOID"])
def test_blocking_rule_with_not_applicable_does_not_block(kind: str) -> None:
    """금지 효과 조건은 켜는 쪽이다(-678 D1). 계약한 적 없으면 해당 없음이라 종합에서 빠지고,
    1년 이내 계약 + 사유 없음이면 막힌다."""
    rule = Rule.model_validate(
        _jeju_rule("R-M08-02", effect=_effect(kind), condition=CONTRACT_AND_NO_REASON)
    )
    never = evaluate_rule(rule, never_contracted({"rental_move_reason": "NONE"}))
    assert never.result == "NOT_APPLICABLE"
    recent = make_context(
        facts={"last_national_rental_contract_date": "2026-03-01", "rental_move_reason": "NONE"}
    )
    assert evaluate_rule(rule, recent).result == "NOT_MET"


def test_none_option_is_an_answer() -> None:
    """선택지 「해당 없음」(`NONE`)은 ANSWERED라 값으로 비교한다(-447 D5). 해당 없음이 아니다."""
    ctx = make_context(facts={"minor_head_exception_type": "NONE"})
    has_exception = cmp(user("minor_head_exception_type"), "!=", const("NONE"))
    assert run(has_exception, ctx) == ("NOT_MET", (), ())


def test_unknown_field_names_are_kept() -> None:
    """모름 때문에 확인 필요가 된 칸 이름을 결과에 남긴다(-414 D4). 물을 칸에는 넣지 않는다."""
    ctx = scoped_context([("SELF", None)], facts={}, unknown_fields=["applicant_monthly_income"])
    expr = {
        "all": [
            cmp(user("applicant_monthly_income"), "<=", const(1)),
            cmp(user("birth_date"), "==", const("2000-01-01")),
        ]
    }
    outcome = evaluate_expr(EXPR.validate_python(expr), ctx)
    assert (outcome.result, outcome.missing_fields) == ("NEEDS_INPUT", ("birth_date",))
    only_unknown = evaluate_expr(EXPR.validate_python(expr["all"][0]), ctx)
    assert (only_unknown.result, only_unknown.unknown_fields) == (
        "NEEDS_REVIEW",
        ("applicant_monthly_income",),
    )


def test_spouse_is_built_from_spouse_columns() -> None:
    """배우자는 행이 없어 본인 칸 `spouse_*`로 사람을 만든다(-414 D3). 빠진 칸은 본인 칸
    이름이다."""
    income = {"agg": "sum", "member": "monthly_income", "scope": "HS-T"}
    members = [("SELF", None), ("SPOUSE", None)]
    married = {"is_married_or_engaged": True, "applicant_monthly_income": 3}
    ctx = scoped_context(members, facts=married | {"spouse_monthly_income": 2}, people=[])
    assert run(cmp(income, "==", const(5)), ctx)[0] == "MET"
    assert [s.member_id for s in ctx.list_member_subjects()] == ["SPOUSE"]

    missing = scoped_context(members, facts=married, people=[])
    assert run(cmp(income, "==", const(5)), missing) == (
        "NEEDS_INPUT",
        ("FIELD_MISSING",),
        ("spouse_monthly_income",),
    )
    single = scoped_context(members, facts={"is_married_or_engaged": False}, people=[])
    assert single.list_member_subjects() == []


def test_catalog_relation_codes_join_household_member_scope() -> None:
    """세대원 행의 조부모·배우자의 부모·손자녀는 그 밖의 세대원(HOUSEHOLD_MEMBER)으로
    센다(-414 D3)."""
    people = [
        {"member_id": "P1", "relation": "GRANDPARENT", "facts": {"owns_house": False}},
        {"member_id": "P2", "relation": "PARENT", "facts": {"owns_house": True}},
    ]
    others = scoped_context([("HOUSEHOLD_MEMBER", None)], people=people)
    homeless = {
        "quantify": "all",
        "scope": "HS-T",
        "where": cmp({"member": "owns_house"}, "==", const(False)),
    }
    assert run(homeless, others)[0] == "MET"
    parents = scoped_context([("PARENT", None)], people=people)
    assert run(homeless, parents)[0] == "NOT_MET"


def test_resident_together_condition_splits_rows() -> None:
    """같은 등본 여부는 엔진이 거르지 않고 세대범위 구성원 조건이 가른다(-414 D3, 11/05 8번)."""
    people = [
        {"member_id": "P1", "relation": "PARENT", "facts": {"is_resident_together": True}},
        {"member_id": "P2", "relation": "PARENT", "facts": {"is_resident_together": False}},
    ]
    count = cmp({"derived": "household_size", "scope": "HS-T"}, "==", const(1))
    assert run(count, scoped_context([("PARENT", RESIDENT)], people=people))[0] == "MET"
    assert run(count, scoped_context([("PARENT", None)], people=people))[0] == "NOT_MET"


def test_count_aggregation_counts_newborn_children() -> None:
    """401: agg count는 세대범위에 든 사람 수다. 출생자녀는 구성원 조건이 기준일로 거르고,
    태아는 출산 예정일이 기준일 뒤라 함께 센다. 포함 여부를 모르는 사람이 있으면 모른다."""
    newborn = cmp({"member": "birth_date"}, ">=", const("2023-03-28"))
    count = {"agg": "count", "member": "birth_date", "scope": "HS-T"}
    people = [
        {"member_id": "C1", "relation": "CHILD", "facts": {"birth_date": "2023-03-28"}},
        {"member_id": "C2", "relation": "CHILD", "facts": {"birth_date": "2027-02-01"}},
        {"member_id": "C3", "relation": "CHILD", "facts": {"birth_date": "2023-03-27"}},
    ]
    assert (
        run(cmp(count, "==", const(2)), scoped_context([("CHILD", newborn)], people=people))[0]
        == "MET"
    )
    older = scoped_context([("CHILD", newborn)], people=people[2:])
    assert run(cmp(count, "==", const(0)), older)[0] == "MET"
    no_date = [{"member_id": "C4", "relation": "CHILD", "facts": {}}]
    missing = scoped_context([("CHILD", newborn)], people=no_date)
    assert run(cmp(count, "==", const(0)), missing)[0] == "NEEDS_INPUT"


# ---- 카탈로그 분류(-392) -----------------------------------------------------


def _classified(condition: dict) -> Any:
    rule = Rule.model_validate(_jeju_rule("R-M08-02", condition=condition))
    return evaluate_rule(rule, make_context())


def test_disqualification_rule_is_direct_check() -> None:
    """결격 칼럼만 읽는 규칙은 계산하지 않고 종합에서 뺀다. 칼럼 키·카탈로그 이름을 단다."""
    e = _classified(cmp(user("nationality_status"), "==", const("FOREIGNER")))
    assert (e.result, e.reasons, e.counted, e.is_direct_check) == (
        "NEEDS_REVIEW",
        ("DIRECT_CHECK",),
        False,
        True,
    )
    assert [(c.key, c.name) for c in e.classification.columns] == [
        ("nationality_status", "국적·거주 신분")
    ]


def test_mixed_review_and_unknown_fields_are_unsupported() -> None:
    """결격과 계산할 칸이 섞이거나, 검토 후보·카탈로그에 없는 본인 칸이면 확인 필요(묻지 않음)."""
    mixed = {
        "all": [
            cmp(user("nationality_status"), "==", const("KOREAN")),
            cmp(user("owns_house"), "==", const(False)),
        ]
    }
    for condition in (
        mixed,
        cmp(user("dependent_siblings"), ">=", const(1)),
        cmp(user("not_in_catalog"), "==", const(True)),
    ):
        e = _classified(condition)
        assert (e.result, e.reasons, e.counted) == ("NEEDS_REVIEW", ("UNSUPPORTED",), True)
        assert e.missing_fields == ()


def test_procedure_and_company_rules_are_excluded() -> None:
    """절차·기업 칼럼 규칙은 판정 대상이 아니라 경로 조건 목록에서 빠진다(D4)."""
    e = _classified(cmp(user("has_duplicate_application"), "==", const(True)))
    assert (e.result, e.counted) == ("NOT_APPLICABLE", False)

    sample = build_catalog_sample()
    rule = next(r for r in sample["rule"] if r["rule_id"] == "R-M08-02")
    rule["condition"] = cmp(user("company_size_type"), "==", const("SME"))
    evaluations = evaluate_track_rules(make_context(sample=sample), rule["apply_track_id"])
    assert "R-M08-02" not in [e.rule_id for e in evaluations]


def test_member_fields_follow_person_columns() -> None:
    """세대원 칸은 사람 행 칼럼이면 그 분류, 카탈로그에 사람별 칸이 없으면(세대원 소득 등) 계산한다
    (D5)."""
    born = {
        "quantify": "any",
        "scope": "HS-M08-parents",
        "where": cmp({"member": "birth_date"}, "<=", const("1970-01-01")),
    }
    income = cmp(
        {"agg": "sum", "member": "monthly_income", "scope": "HS-M08-parents"}, "<=", const(1)
    )
    for condition in (born, income):
        assert not _classified(condition).is_direct_check
        assert _classified(condition).reasons != ("UNSUPPORTED",)


@pytest.mark.parametrize("kind", ["CANNOT_APPLY", "VOID"])
def test_blocking_unsupported_rule_is_direct_check(kind: str) -> None:
    """415 뒤 칼럼 밖 신청 제한은 미등록(UNSUPPORTED)으로 나온다. 막는 쪽이면 자가 확인처럼
    직접 확인이고 종합에서 뺀다(-408 재호출, 김제 외국인 신청 불가)."""
    rule = Rule.model_validate(
        _jeju_rule("R-M08-04", method="UNSUPPORTED", effect=_effect(kind), condition=ALWAYS)
    )
    e = evaluate_rule(rule, make_context())
    assert (e.result, e.reasons, e.counted, e.is_direct_check) == (
        "NEEDS_REVIEW",
        ("DIRECT_CHECK",),
        False,
        True,
    )


def test_passing_unsupported_rule_is_still_counted() -> None:
    """통과 조건형 미등록 규칙은 지금처럼 확인 필요로 센다."""
    rule = Rule.model_validate(
        _jeju_rule("R-M08-04", method="UNSUPPORTED", effect=_effect("ELIGIBLE"), condition=ALWAYS)
    )
    e = evaluate_rule(rule, make_context())
    assert e.counted and e.result == "NEEDS_REVIEW"


NO_COLUMN = cmp(user("NO_COLUMN|수급자 선정기준 소득인정액 이하"), "==", const(True))
MARRIED = cmp(user("is_married_or_engaged"), "==", const(True))


def _unsupported(condition: dict, **changes: Any) -> Rule:
    values = {"method": "UNSUPPORTED", "effect": _effect("ASSIGN_RANK") | {"value": 1}}
    return Rule.model_validate(_jeju_rule("R-M08-04", condition=condition, **(values | changes)))


@pytest.mark.parametrize(
    ("condition", "married", "expected"),
    [
        # all: 아는 칸이 충족 안 됨이면 자리표시와 상관없이 충족 안 됨(-639 영구임대 사목)
        ({"all": [MARRIED, NO_COLUMN]}, False, "NOT_MET"),
        ({"all": [MARRIED, NO_COLUMN]}, True, "NEEDS_REVIEW"),
        # any: 칸 없는 대안이 맞을 수 있어 충족 안 됨을 내지 않는다
        ({"any": [MARRIED, NO_COLUMN]}, False, "NEEDS_REVIEW"),
        ({"any": [MARRIED, NO_COLUMN]}, True, "NEEDS_REVIEW"),
    ],
)
def test_unsupported_rule_with_placeholder_keeps_known_not_met(
    condition: dict, married: bool, expected: str
) -> None:
    """미등록 규칙의 조건식에 칸 없는 요건 자리표시(`NO_COLUMN|`)가 있으면, 아는 칸만으로 충족
    안 됨일 때 확인 필요로 덮지 않는다. 충족이 될 수 있으면 지금처럼 확인 필요다(-639)."""
    e = evaluate_rule(
        _unsupported(condition), make_context(facts={"is_married_or_engaged": married})
    )
    assert e.result == expected
    if expected == "NEEDS_REVIEW":
        assert "UNSUPPORTED" in e.reasons


def test_unsupported_rule_without_placeholder_stays_needs_review() -> None:
    """자리표시가 없는 미등록 규칙은 표현되는 대안만 썼을 수 있어(지시 488-v1까지) 충족 안
    됨이어도 지금처럼 확인 필요다. 옛 이름 변환 표시(`UNSUPPORTED|`)도 근거가 아니다."""
    legacy = cmp(user("UNSUPPORTED|old_field"), "==", const(True))
    for condition in (MARRIED, {"all": [MARRIED, legacy]}):
        e = evaluate_rule(
            _unsupported(condition), make_context(facts={"is_married_or_engaged": False})
        )
        assert (e.result, e.reasons) == ("NEEDS_REVIEW", ("UNSUPPORTED",))


def test_placeholder_does_not_skip_other_failures() -> None:
    """미등록 말고 다른 검증 실패가 있으면 조건식을 믿을 수 없어 지금처럼 덮는다."""
    rule = _unsupported(
        {"all": [MARRIED, NO_COLUMN]},
        validation_status="UNRESOLVED",
        failure_reasons=["UNSUPPORTED", "EXTERNAL_DEPENDENCY"],
    )
    e = evaluate_rule(rule, make_context(facts={"is_married_or_engaged": False}))
    assert e.result == "NEEDS_REVIEW"
    assert set(e.reasons) == {"UNSUPPORTED", "EXTERNAL_DEPENDENCY"}


def test_placeholder_is_not_a_field_to_ask() -> None:
    """자리표시는 묻지 않고 화면 재료에도 내지 않는다."""
    assert list_used_fields(EXPR.validate_python({"all": [MARRIED, NO_COLUMN]})) == [
        "is_married_or_engaged"
    ]


def test_separated_spouse_household_is_uncertain() -> None:
    """LH 세대구성원 정의는 세대 분리된 배우자의 등본 사람까지 넣는다. 행이 없어 배우자가 따로
    등재돼 있으면 포함 여부 모름이다. 배우자가 같은 등본이거나 미혼이면 막지 않는다(-408)."""
    members = [("SELF", None), ("SPOUSE", None), ("PARENT", RESIDENT), ("CHILD", RESIDENT)]
    homeless = {
        "quantify": "all",
        "scope": "HS-T",
        "where": cmp({"member": "owns_house"}, "==", const(False)),
    }
    married = {
        "owns_house": False,
        "is_married_or_engaged": True,
        "spouse_owns_house": False,
    }
    together = married | {"has_co_registered_members": True, "co_registered_relations": ["SPOUSE"]}
    assert run(homeless, scoped_context(members, facts=together, people=[]))[0] == "MET"
    apart = married | {"has_co_registered_members": False}
    assert run(homeless, scoped_context(members, facts=apart, people=[]))[0] == "NEEDS_REVIEW"
    single = {
        "owns_house": False,
        "is_married_or_engaged": False,
        "has_co_registered_members": False,
    }
    assert run(homeless, scoped_context(members, facts=single, people=[]))[0] == "MET"
    # 「본인과 부모」처럼 같은 등본 조건이 없는 범위는 보지 않는다
    plain = [("SELF", None), ("SPOUSE", None)]
    assert run(homeless, scoped_context(plain, facts=apart, people=[]))[0] == "MET"

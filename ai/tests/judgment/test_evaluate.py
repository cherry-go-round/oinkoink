"""판정 엔진 조건식 해석(S15P31A303-271)을 U4 정답 10건과 단위 케이스로 검사한다.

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


def build_context(case: dict) -> JudgmentContext:
    extraction = ExtractionResult.model_validate(build_case_input(case))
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


def make_context(
    facts: dict[str, Any] | None = None,
    members: list[dict] | None = None,
    extra: dict[str, Any] | None = None,
    sample: dict | None = None,
) -> JudgmentContext:
    request = copy.deepcopy(BASE_CASE["request"])
    if facts is not None:
        request["person"]["facts"] = facts
    if members is not None:
        request["person"]["members"] = members
    request.update(extra or {})
    extraction = ExtractionResult.model_validate(sample or build_case_input(BASE_CASE))
    return JudgmentContext.create(extraction, DetailRequest.model_validate(request))


def run(expr: dict, ctx: JudgmentContext | None = None) -> tuple[str, tuple, tuple]:
    outcome = evaluate_expr(EXPR.validate_python(expr), ctx or make_context())
    return outcome.result, outcome.reasons, outcome.missing_fields


def cmp(left: dict, op: str, right: dict) -> dict:
    return {"cmp": op, "left": left, "right": right}


def user(name: str) -> dict:
    return {"user": name}


def const(value: Any, unit: str | None = None) -> dict:
    return {"const": value} | ({"unit": unit} if unit else {})


def parent(member_id: str, **facts: Any) -> dict:
    base = {
        "alive": True,
        "parents_divorced": False,
        "same_registry": False,
        "lived_with_before_split": False,
    }
    return {"member_id": member_id, "relation": "PARENT", "facts": base | facts}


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


def test_missing_wins_over_unknown_in_one_comparison() -> None:
    """빠짐 → NEEDS_INPUT, 모름 → NEEDS_REVIEW, 둘 다면 빠짐(D2). 0은 값이다."""
    base = make_context(facts={"n": 0})
    request = base.request.model_copy(deep=True)
    request.person.unknown_fields = ["owns_house_self"]
    ctx = JudgmentContext.create(base.extraction, request)
    assert run(cmp(user("owns_house_self"), "==", user("no_such_field")), ctx)[0] == "NEEDS_INPUT"
    assert run(cmp(user("owns_house_self"), "==", const(False)), ctx) == (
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
        ctx = make_context(facts={"graduation_or_dropout_date": field_date})
        diff = {
            "date_diff": {
                "from": user("graduation_or_dropout_date"),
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
    ctx = make_context(facts={"graduation_or_dropout_date": "2020-02-29"})

    def years_to(end: str) -> str:
        diff = {
            "date_diff": {
                "from": user("graduation_or_dropout_date"),
                "to": const(end),
                "unit": "years",
            }
        }
        return run(cmp(diff, "<", const(7, "years")), ctx)[0]

    assert years_to("2027-02-28") == "MET"
    assert years_to("2027-03-01") == "NOT_MET"


def test_sum_lists_every_missing_member() -> None:
    """합계에 빠진 세대원이 있으면 빠진 칸을 모두 적는다(D3 1차)."""
    ctx = make_context(
        facts={"monthly_income": 1},
        members=[parent("M1"), parent("M2", monthly_income=1)],
    )
    expr = cmp(
        {"agg": "sum", "member": "monthly_income", "scope": "HS-M08-self-parents"},
        "<=",
        const(10),
    )
    assert run(expr, ctx) == ("NEEDS_INPUT", ("FIELD_MISSING",), ("M1.monthly_income",))


def test_member_condition_missing_makes_member_uncertain() -> None:
    """구성원 조건 칸이 빠지면 포함 여부 모름 → 그 칸을 묻는다(D4). 결과를 못 바꾸면 묻지 않는다."""
    m1 = parent("M1", owns_house=True)
    del m1["facts"]["alive"]
    ctx = make_context(members=[m1])
    owns = {
        "quantify": "all",
        "scope": "HS-M08-parents",
        "where": cmp({"member": "owns_house"}, "==", const(False)),
    }
    assert run(owns, ctx) == ("NEEDS_INPUT", ("FIELD_MISSING",), ("M1.alive",))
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
    # 본인 값도 읽는 규칙은 해당 없음이 아니다
    rule = next(r for r in ctx.extraction.rule if r.rule_id == "R-M08-05")
    assert evaluate_rule(rule, ctx).result == "NOT_MET"


def test_lookup_out_of_table_and_unit_mismatch_are_unsupported() -> None:
    lookup = {"lookup": "LT-M08-income100", "key": {"household_size": const(9)}}
    assert run(cmp(const(1), "<=", lookup)) == ("NEEDS_REVIEW", ("UNSUPPORTED",), ())
    lookup["key"]["household_size"] = const(3)
    assert run(cmp(const(8168429), "<=", lookup))[0] == "MET"
    assert run(cmp(const(1, "KRW"), "<=", lookup))[1] == ("UNSUPPORTED",)
    lookup["key"]["household_size"] = user("no_such_field")
    assert run(cmp(const(1), "<=", lookup))[0] == "NEEDS_INPUT"


def test_unit_attr_and_doc_state_are_unsupported() -> None:
    assert run(cmp({"unit_attr": "gu"}, "==", const("x")))[1] == ("UNSUPPORTED",)
    assert run(cmp({"doc_state": "DR-1"}, "==", const("x")))[1] == ("UNSUPPORTED",)


def _jeju_rule(rule_id: str, **changes: Any) -> dict:
    rule = next(r for r in build_case_input(BASE_CASE)["rule"] if r["rule_id"] == rule_id)
    return copy.deepcopy(rule) | changes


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


def test_self_check_answers() -> None:
    rule = Rule.model_validate(_jeju_rule("R-M08-04"))
    assert evaluate_rule(rule, make_context()).tags == ("SELF_ANSWER",)
    e = evaluate_rule(rule, make_context(extra={"self_check_answers": {}}))
    assert (e.result, e.reasons) == ("NEEDS_INPUT", ("ANSWER_MISSING",))
    e = evaluate_rule(rule, make_context(extra={"self_check_answers": {"R-M08-04": "NO"}}))
    assert e.result == "NOT_MET"


# ---- 효과·칸 읽기(233) ------------------------------------------------------


def _effect(kind: str) -> dict:
    return {"kind": kind, "value": None, "formula": None}


def _answer(value: str, rule_id: str = "R-M08-04") -> JudgmentContext:
    return make_context(extra={"self_check_answers": {rule_id: value}})


@pytest.mark.parametrize("kind", ["CANNOT_APPLY", "VOID"])
def test_blocking_effect_turns_true_condition_into_not_met(kind: str) -> None:
    """금지 효과는 조건(금지 상태)이 참이면 막힘(NOT_MET), 거짓이면 통과(MET)다."""
    married = cmp(user("is_married"), "==", const(True))
    rule = Rule.model_validate(_jeju_rule("R-M08-02", effect=_effect(kind), condition=married))
    assert evaluate_rule(rule, make_context(facts={"is_married": False})).result == "MET"
    assert evaluate_rule(rule, make_context(facts={"is_married": True})).result == "NOT_MET"
    assert evaluate_rule(rule, make_context(facts={})).result == "NEEDS_INPUT"


def test_self_check_yes_means_question_is_true() -> None:
    """예 = 질문 문장이 사실 = 조건 참. "외국인입니까?"(신청 불가)는 아니오면 통과, 예면 막힘."""
    question = "신청자 본인은 외국인입니까?"
    rule = Rule.model_validate(
        _jeju_rule("R-M08-04", effect=_effect("CANNOT_APPLY"), self_check_question=question)
    )
    assert evaluate_rule(rule, _answer("NO")).result == "MET"
    assert evaluate_rule(rule, _answer("YES")).result == "NOT_MET"
    e = evaluate_rule(rule, _answer("UNKNOWN"))
    assert (e.result, e.reasons) == ("NEEDS_REVIEW", ("USER_UNKNOWN",))


def test_certainty_overlay_applies_after_effect() -> None:
    """확정도 NEEDS_REVIEW 금지 규칙은 통과(MET)를 확인 필요로 덮고 막힘은 그대로 둔다(D12)."""
    rule = Rule.model_validate(
        _jeju_rule("R-M08-04", effect=_effect("CANNOT_APPLY"), certainty="NEEDS_REVIEW")
    )
    e = evaluate_rule(rule, _answer("NO"))
    assert (e.result, e.reasons) == ("NEEDS_REVIEW", ("CLAUSE_UNCERTAIN",))
    assert evaluate_rule(rule, _answer("YES")).result == "NOT_MET"


def test_conflict_group_compares_results_after_effect() -> None:
    """통과 조건 "외국인이 아닙니까?" 예와 신청 불가 "외국인입니까?" 아니오는 같은 결과다(D11)."""
    sample = build_case_input(BASE_CASE)
    allowed = next(r for r in sample["rule"] if r["rule_id"] == "R-M08-04")
    allowed["conflict_group"] = "CG-1"
    banned = copy.deepcopy(allowed) | {
        "rule_id": "R-M08-91",
        "source_order": 91,
        "effect": _effect("CANNOT_APPLY"),
    }
    sample["rule"].append(banned)
    answers = {"R-M08-04": "YES", "R-M08-91": "NO"}
    ctx = make_context(sample=sample, extra={"self_check_answers": answers})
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
    """세대범위의 본인은 세대원 칸 owns_house를 본인 칸 owns_house_self로 읽는다(170 원인 A)."""
    where = cmp({"member": "owns_house"}, "==", const(False))
    owns = {"quantify": "all", "scope": "HS-M08-self-parents", "where": where}
    parents = [parent("M1", owns_house=False)]
    assert run(owns, make_context(facts={"owns_house_self": False}, members=parents))[0] == "MET"
    assert run(owns, make_context(facts={"owns_house_self": True}, members=parents))[0] == "NOT_MET"
    missing = run(owns, make_context(facts={}, members=parents))
    assert missing == ("NEEDS_INPUT", ("FIELD_MISSING",), ("owns_house_self",))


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
    """익산 무주택 완화(448): 소유자라도 완화 질문에 답하기 전에는 탈락시키지 않는다."""
    sample = build_case_input(BASE_CASE)
    relaxed = next(r for r in sample["rule"] if r["rule_id"] == "R-M08-04")
    relaxed["conflict_group"] = "CG-1"
    owner = copy.deepcopy(next(r for r in sample["rule"] if r["rule_id"] == "R-M08-03"))
    owner |= {"rule_id": "R-M08-90", "source_order": 90, "conflict_group": "CG-1"}
    owner["condition"] = FALSE
    sample["rule"].append(owner)
    track = relaxed["apply_track_id"]

    def pair(answers: dict[str, str]) -> list:
        extra = {"self_check_answers": answers}
        evaluations = evaluate_track_rules(make_context(sample=sample, extra=extra), track)
        return [e for e in evaluations if e.rule.conflict_group == "CG-1"]

    waiting = pair({})
    assert [e.result for e in waiting] == ["NEEDS_INPUT", "NEEDS_INPUT"]
    assert waiting[1].reasons == waiting[0].reasons
    # 답을 받으면 지금 규칙대로 풀린다
    assert {e.result for e in pair({"R-M08-04": "NO"})} == {"NOT_MET"}
    assert {e.reasons for e in pair({"R-M08-04": "YES"})} == {("CLAUSE_CONFLICT",)}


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
    rule = next(r for r in make_context().extraction.rule if r.rule_id == "R-M08-05")
    assert list_used_fields(rule.condition) == [
        "is_basic_livelihood",
        "same_registry",
        "birth_date",
    ]

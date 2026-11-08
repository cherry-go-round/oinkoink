"""495-v1 지시가 내는 신혼부부 자녀 나이·청년 사회초년생 조건식을 엔진이 판정하는지(S15P31A303-495).
공고일은 제주 샘플 2026-10-02다."""

import copy
import json
from pathlib import Path
from typing import Any

from pydantic import TypeAdapter

from oinkoink_ai.judgment.classify import RuleClass, classify_rule
from oinkoink_ai.judgment.context import JudgmentContext
from oinkoink_ai.judgment.contract import DetailRequest
from oinkoink_ai.judgment.evaluate import evaluate_expr
from oinkoink_ai.schema import ExtractionResult
from oinkoink_ai.schema.expr import Expr

FIXTURES = Path(__file__).parents[1] / "fixtures"
EXPR: TypeAdapter[Any] = TypeAdapter(Expr)
NOTICE = {"notice": "notice_date"}


def _load(path: str) -> dict:
    return json.loads((FIXTURES / path).read_text(encoding="utf-8"))


def _context(facts: dict, members: list[dict] | None = None) -> JudgmentContext:
    sample = _load("extraction_samples/jeju-youth-purchase.json")
    scope = copy.deepcopy(sample["household_scope"][0])
    scope["household_scope_id"] = "HS-child"
    scope["members"] = [{"relation": "CHILD"}]
    scope["applies_when"] = None
    sample["household_scope"] = [scope]
    request = _load("judgment_cases/U4-01.json")["request"]
    request["person"].update(
        facts={"has_co_registered_members": False} | facts,
        members=members or [],
        unknown_fields=[],
        not_applicable_fields=[],
    )
    return JudgmentContext.create(
        ExtractionResult.model_validate(sample), DetailRequest.model_validate(request)
    )


def _run(expr: dict, ctx: JudgmentContext) -> tuple[str, tuple]:
    outcome = evaluate_expr(EXPR.validate_python(expr), ctx)
    return outcome.result, outcome.missing_fields


def _cmp(left: dict, op: str, right: Any, unit: str | None = None) -> dict:
    return {"cmp": op, "left": left, "right": {"const": right} | ({"unit": unit} if unit else {})}


def _age(source: dict, unit: str = "years") -> dict:
    return {"date_diff": {"from": source, "to": NOTICE, "unit": unit}}


CHILD_UNDER_7 = {
    "quantify": "any",
    "scope": "HS-child",
    "where": _cmp(_age({"member": "birth_date"}), "<=", 6, "years"),
}
YOUTH = {
    "any": [
        {
            "all": [
                _cmp(_age({"user": "birth_date"}), ">=", 19, "years"),
                _cmp(_age({"user": "birth_date"}), "<=", 39, "years"),
            ]
        },
        {
            "all": [
                {
                    "any": [
                        _cmp({"user": "applicant_monthly_income"}, ">", 0, "KRW"),
                        {
                            "all": [
                                _cmp({"user": "is_unemployment_benefit_eligible"}, "==", True),
                                _cmp(_age({"user": "retirement_date"}), "<", 1, "years"),
                            ]
                        },
                        _cmp({"user": "is_artist"}, "==", True),
                    ]
                },
                _cmp({"user": "income_work_period"}, "<=", 60, "months"),
            ]
        },
    ]
}


def _child(birth_date: str) -> dict:
    return {
        "member_id": "C1",
        "relation": "CHILD",
        "facts": {"birth_date": birth_date, "is_resident_together": True},
    }


def test_child_six_or_under_counts_full_years() -> None:
    assert _run(CHILD_UNDER_7, _context({}, [_child("2020-10-02")]))[0] == "MET"  # 만 6세
    assert _run(CHILD_UNDER_7, _context({}, [_child("2019-10-03")]))[0] == "MET"  # 하루 모자란 7세
    assert _run(CHILD_UNDER_7, _context({}, [_child("2019-10-02")]))[0] == "NOT_MET"  # 만 7세
    assert _run(CHILD_UNDER_7, _context({}, []))[0] == "NOT_MET"  # 자녀 없음


def test_youth_age_passes_without_asking_work_period() -> None:
    ctx = _context({"birth_date": "1996-10-02", "applicant_monthly_income": 3_000_000})
    assert _run(YOUTH, ctx) == ("MET", ())


def test_youth_over_39_needs_work_period() -> None:
    facts = {"birth_date": "1986-10-01", "applicant_monthly_income": 4_000_000}
    assert _run(YOUTH, _context(facts)) == ("NEEDS_INPUT", ("income_work_period",))
    assert _run(YOUTH, _context(facts | {"income_work_period": 180}))[0] == "NOT_MET"  # LHH-05
    assert _run(YOUTH, _context(facts | {"income_work_period": 36}))[0] == "MET"


def test_rule_reading_work_period_is_judged() -> None:
    # 495에서 income_work_period를 검토 후보에서 필요할 때 받는 정보로 옮겼다
    rule = ExtractionResult.model_validate(
        _load("extraction_samples/jeju-youth-purchase.json")
    ).rule[0]
    refs = [("user", "birth_date"), ("user", "income_work_period"), ("user", "is_artist")]
    assert classify_rule(rule, refs).kind == RuleClass.JUDGE

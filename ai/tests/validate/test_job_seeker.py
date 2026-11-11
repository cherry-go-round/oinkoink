"""취업준비생 갈래 보정(P6 ⑪, 494): 졸업일·최종 학교 유형 갈래에 is_job_seeker == true."""

import json
from pathlib import Path

from oinkoink_ai.schema.models import Rule
from oinkoink_ai.validate.job_seeker import (
    JOB_SEEKER_GATE,
    NATIONAL_MERIT_GATE,
    add_job_seeker_gate,
    add_national_merit_gate,
)

SAMPLE = Path(__file__).parents[1] / "fixtures" / "extraction_samples" / "jeju-youth-purchase.json"
GRADUATED = {
    "cmp": "<",
    "left": {"date_diff": {"from": {"user": "graduation_date"}, "to": {"notice": "notice_date"},
                           "unit": "years"}},
    "right": {"const": 2, "unit": "years"},
}  # fmt: skip
SCHOOL = {"in": {"user": "last_school_type"}, "set": ["HIGH_SCHOOL", "UNIVERSITY"]}
STUDENT = {"cmp": "==", "left": {"user": "is_university_student"}, "right": {"const": True}}
JOB_SEEKER = {"cmp": "==", "left": {"user": "is_job_seeker"}, "right": {"const": True}}


def _rule(condition: dict) -> Rule:
    data = json.loads(SAMPLE.read_text("utf-8"))["rule"][0]
    return Rule.model_validate(data | {"condition": condition})


def _condition(rule: Rule) -> dict:
    return json.loads(rule.model_dump_json(by_alias=True, exclude_none=True))["condition"]


def test_job_seeker_branch_gets_gate() -> None:
    """404 정선 B10-02: 「재학 and 대학 유형」 또는 「졸업 2년 이내 and 최종 학교 유형」."""
    rule = _rule({"any": [{"all": [STUDENT]}, {"all": [GRADUATED, SCHOOL]}]})

    fixed = add_job_seeker_gate(rule)

    assert fixed is not None
    student, job_seeker = _condition(fixed)["any"]
    assert student == {"all": [STUDENT]}  # 학생 갈래는 그대로
    assert job_seeker["all"][-1] == JOB_SEEKER_GATE


def test_branch_with_job_seeker_is_left_alone() -> None:
    rule = _rule({"all": [JOB_SEEKER, GRADUATED, SCHOOL]})
    assert add_job_seeker_gate(rule) is None


def test_bare_comparison_is_wrapped() -> None:
    fixed = add_job_seeker_gate(_rule({"any": [STUDENT, GRADUATED]}))

    assert fixed is not None
    assert _condition(fixed)["any"][1] == {"all": [GRADUATED, JOB_SEEKER_GATE]}


def test_other_fields_and_negation_are_untouched() -> None:
    assert add_job_seeker_gate(_rule({"all": [STUDENT]})) is None
    assert add_job_seeker_gate(_rule({"not": {"all": [GRADUATED, SCHOOL]}})) is None


CATEGORY = {
    "cmp": "==",
    "left": {"user": "national_merit_category"},
    "right": {"const": "NATIONAL_MERIT"},
}
GRADE = {"in": {"user": "national_merit_injury_grade"}, "set": ["GRADE_1", "GRADE_7"]}
DISABLED = {"contains": {"user": "registered_disabled_relations"}, "any_of": ["SELF"]}
MERIT = {"cmp": "==", "left": {"user": "is_national_merit"}, "right": {"const": True}}


def test_national_merit_branch_gets_gate() -> None:
    """657 GH 경기행복주택 B16-01: 「본인 장애인」 또는 「국가유공자 and 상이 1~7급」에서 유공자
    여부가 빠지면 유공자가 아닌 사람에게 구분 칸을 묻는다. 유공자 갈래에만 더한다."""
    rule = _rule({"any": [DISABLED, {"all": [CATEGORY, GRADE]}]})

    fixed = add_national_merit_gate(rule)

    assert fixed is not None
    disabled, merit = _condition(fixed)["any"]
    assert disabled == DISABLED
    assert merit["all"][-1] == NATIONAL_MERIT_GATE


def test_national_merit_branch_with_gate_is_unchanged() -> None:
    """657 B12-01(청년 주거약자)처럼 이미 is_national_merit가 있으면 그대로다."""
    rule = _rule({"any": [DISABLED, {"all": [MERIT, CATEGORY, GRADE]}]})

    assert add_national_merit_gate(rule) is None

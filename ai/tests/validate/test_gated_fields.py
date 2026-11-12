"""조건부 칸 요건 묶기(679): 해당 없음이 빠져 요건이 참이 되는 갈래에만 표시 조건을 묶는다."""

import json
from pathlib import Path

from oinkoink_ai.schema.codes import ValidationStatus
from oinkoink_ai.schema.models import Rule
from oinkoink_ai.validate.gated_fields import align_gated_fields

SAMPLE = json.loads(
    (
        Path(__file__).parents[1] / "fixtures" / "extraction_samples" / "jeju-youth-purchase.json"
    ).read_text("utf-8")
)
ACCOUNT = {"cmp": "==", "left": {"user": "has_subscription_account"}, "right": {"const": True}}
COUNT_24 = {"cmp": ">=", "left": {"user": "subscription_payment_count"}, "right": {"const": 24}}
JOIN_24 = {"cmp": ">=", "left": {"user": "subscription_join_period_months"}, "right": {"const": 24}}
INCOME = {"cmp": "<=", "left": {"user": "applicant_monthly_income"}, "right": {"const": 1}}
SEEKER = {"cmp": "==", "left": {"user": "is_job_seeker"}, "right": {"const": True}}
SPOUSE_INCOME = {"cmp": "<=", "left": {"user": "spouse_monthly_income"}, "right": {"const": 1}}
STAY_3Y = {
    "cmp": ">=",
    "left": {
        "date_diff": {
            "from": {"user": "residence_start_date"},
            "to": {"notice": "notice_date"},
            "unit": "years",
        }
    },
    "right": {"const": 3, "unit": "years"},
}


def _rule(condition: dict) -> Rule:
    return Rule.model_validate(SAMPLE["rule"][0] | {"condition": condition})


def _condition(rule: Rule) -> dict:
    return json.loads(rule.model_dump_json(by_alias=True, exclude_none=True))["condition"]


def _strip(node: dict) -> dict:
    """비교 상수의 `unit: None`을 지워 원래 조건식과 견준다."""
    return json.loads(json.dumps(node).replace(', "unit": null', ""))


def test_requirement_with_other_branch_gets_gate() -> None:
    """「소득 ∧ 청약 24회」는 통장이 없는 사람에게 소득만으로 참이 되므로 통장 있음을 묶는다."""
    rule = _rule({"all": [INCOME, COUNT_24]})

    result = align_gated_fields([rule])

    fixed = _strip(_condition(result.rules[0]))
    assert fixed == {"all": [INCOME, {"all": [ACCOUNT, COUNT_24]}]}
    assert result.rules[0].validation_status == rule.validation_status
    assert len(result.marks) == 1


def test_branches_with_same_gate_stay() -> None:
    """가입 기간(계산 칸, 가입일 조건을 물려받음)과 횟수가 같은 조건이면 규칙 전체가 빠진다."""
    rule = _rule({"all": [JOIN_24, COUNT_24]})

    result = align_gated_fields([rule])

    assert result.rules[0] is rule
    assert result.marks == []


def test_upper_bound_any_and_read_gate_stay() -> None:
    """상한 비교, any 갈래, 조건 칸을 이미 읽는 규칙은 그대로 둔다."""
    rules = [
        _rule({"all": [INCOME, SPOUSE_INCOME]}),
        _rule({"any": [INCOME, COUNT_24]}),
        _rule({"all": [INCOME, ACCOUNT, COUNT_24]}),
    ]

    result = align_gated_fields(rules)

    assert [r is s for r, s in zip(result.rules, rules, strict=True)] == [True, True, True]
    assert result.marks == []


def test_negated_branch_is_only_marked() -> None:
    """not 아래 갈래는 묶으면 뜻이 뒤집혀 그대로 두고 표시만 한다."""
    rule = _rule({"not": {"all": [INCOME, COUNT_24]}})

    result = align_gated_fields([rule])

    assert _strip(_condition(result.rules[0])) == {"not": {"all": [INCOME, COUNT_24]}}
    assert result.rules[0].validation_status == rule.validation_status
    assert len(result.marks) == 1


def test_notice_region_gate_marks_rule_unresolved() -> None:
    """거주 시작일 조건(공고 지역)은 식으로 옮길 수 없어 확인 필요로 둔다(SH428 B19-05 꼴)."""
    rule = _rule({"all": [SEEKER, STAY_3Y]})

    result = align_gated_fields([rule])

    fixed = result.rules[0]
    assert fixed.validation_status == ValidationStatus.UNRESOLVED
    assert "UNSUPPORTED" in fixed.failure_reasons
    assert _strip(_condition(fixed)) == _strip({"all": [SEEKER, STAY_3Y]})

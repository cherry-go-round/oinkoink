"""경로 식별 조건 유도(P6b, 336): 쓰는 규칙 고르기, 우선공급 물려받기, 근거, 엔진 식별."""

import json
from pathlib import Path
from typing import Any

import pytest

from oinkoink_ai.schema.codes import ApplicantType, ApplyUnit, SupplyClass
from oinkoink_ai.schema.models import ApplyTrack, Rule
from oinkoink_ai.schema.result import ExtractionResult
from oinkoink_ai.validate.track_conditions import derive_track_conditions

SAMPLE = Path(__file__).parents[1] / "fixtures" / "extraction_samples" / "jeju-youth-purchase.json"
SINGLE = {
    "cmp": "==",
    "left": {"user": "is_married_or_engaged"},
    "right": {"const": False, "unit": None},
}
ELDER = {
    "cmp": ">=",
    "left": {
        "date_diff": {
            "from": {"user": "birth_date"},
            "to": {"notice": "notice_date"},
            "unit": "years",
        }
    },
    "right": {"const": 65, "unit": "years"},
}
INCOME = {
    "cmp": "<=",
    "left": {"user": "applicant_monthly_income"},
    "right": {"const": 100, "unit": "KRW"},
}
GENERAL_SENTENCE = "공고일 현재 일반공급대상자의 요건을 모두 갖추고 아래 순위의 요건을 갖춘 자"


@pytest.fixture(scope="module")
def sample() -> ExtractionResult:
    return ExtractionResult.model_validate(json.loads(SAMPLE.read_text("utf-8")))


def _track(
    n: int, applicant: ApplicantType, supply: SupplyClass, evidence: str = "C-t-0001"
) -> ApplyTrack:
    return ApplyTrack(
        apply_track_id=f"AT-{n}",
        notice_version_id="NV-M08-1",
        applicant_type=applicant,
        supply_class=supply,
        criteria_group="DEFAULT",
        apply_unit=ApplyUnit.HOUSE_TYPE,
        source_label=applicant.value,
        evidence_clause_ids=[evidence],
        natural_key=f"{applicant.value}|{supply.value}|DEFAULT",
    )


GENERAL = _track(1, ApplicantType.ELDERLY, SupplyClass.GENERAL)
YOUTH = _track(2, ApplicantType.YOUTH, SupplyClass.GENERAL)
PRIORITY = _track(3, ApplicantType.ELDERLY, SupplyClass.PRIORITY, "C-t-0002")
TEXTS = {"C-t-0001": "일반공급 신청 자격", "C-t-0002": GENERAL_SENTENCE}


def _rule(sample: ExtractionResult, rule_id: str, track: str | None, condition: Any, **changes):
    base = next(r for r in sample.rule if r.stage == "APPLY" and r.effect.kind == "ELIGIBLE")
    data = base.model_dump(mode="json", by_alias=True) | {
        "rule_id": rule_id,
        "apply_track_id": track,
        "condition": condition,
        "method": "ENGINE",
        "certainty": "CONFIRMED",
        "validation_status": "PASSED",
        "failure_reasons": None,
        "scope_unit": None,
        "conflict_group": None,
        "household_scope_id": None,
        "self_check_question": None,
        "self_check_answer_type": None,
        "self_check_options": None,
        "evidence_clause_ids": ["C-t-0009"],
    }
    return Rule.model_validate(data | changes)


def _condition(track: ApplyTrack) -> Any:
    return track.model_dump(mode="json", by_alias=True)["type_condition"]


def test_one_track_is_left_alone(sample: ExtractionResult) -> None:
    rules = [_rule(sample, "R-1", GENERAL.apply_track_id, ELDER)]

    tracks, report = derive_track_conditions([GENERAL], rules, TEXTS)

    assert tracks == [GENERAL] and tracks[0].type_condition is None
    assert report == []


def test_one_rule_is_used_as_is_and_rule_evidence_is_added(sample: ExtractionResult) -> None:
    rules = [_rule(sample, "R-1", GENERAL.apply_track_id, ELDER)]

    tracks, report = derive_track_conditions([GENERAL, YOUTH], rules, TEXTS)

    assert _condition(tracks[0]) == ELDER
    assert tracks[0].evidence_clause_ids == ["C-t-0001", "C-t-0009"]
    assert tracks[1].type_condition is None  # 못 뽑은 경로는 비운다
    assert report[0]["rule_ids"] == ["R-1"] and report[1]["rule_ids"] == []


def test_many_rules_are_joined_with_all(sample: ExtractionResult) -> None:
    rules = [
        _rule(sample, "R-1", GENERAL.apply_track_id, ELDER),
        _rule(sample, "R-2", GENERAL.apply_track_id, SINGLE),
    ]

    tracks, _ = derive_track_conditions([GENERAL, YOUTH], rules, TEXTS)

    assert _condition(tracks[0]) == {"all": [ELDER, SINGLE]}


@pytest.mark.parametrize(
    "changes",
    [
        {"stage": "SELECT"},
        {"effect": {"kind": "CANNOT_APPLY"}},
        {"certainty": "NEEDS_REVIEW"},
        {"validation_status": "UNRESOLVED", "failure_reasons": ["SCHEMA_INVALID"]},
        {"scope_unit": {"kind": "RANK", "value": 1}},
        {"conflict_group": "CG-1"},
        {"household_scope_id": "HS-1"},
    ],
)
def test_rule_that_may_be_alternative_or_doubtful_is_not_used(
    sample: ExtractionResult, changes: dict[str, Any]
) -> None:
    rules = [_rule(sample, "R-1", GENERAL.apply_track_id, ELDER, **changes)]

    tracks, _ = derive_track_conditions([GENERAL, YOUTH], rules, TEXTS)

    assert tracks[0].type_condition is None


@pytest.mark.parametrize(
    "condition",
    [
        INCOME,  # 자격 칸
        {"all": [ELDER, INCOME]},  # 식별 칸과 자격 칸이 섞임
        {
            "quantify": "any",
            "scope": "HS-1",
            "where": {"cmp": "==", "left": {"member": "relation"}, "right": {"const": "CHILD"}},
        },
    ],
)
def test_rule_reading_other_fields_is_not_used(sample: ExtractionResult, condition: Any) -> None:
    rules = [_rule(sample, "R-1", GENERAL.apply_track_id, condition)]

    tracks, _ = derive_track_conditions([GENERAL, YOUTH], rules, TEXTS)

    assert tracks[0].type_condition is None


def test_common_rule_is_not_used(sample: ExtractionResult) -> None:
    rules = [_rule(sample, "R-1", None, SINGLE)]

    tracks, _ = derive_track_conditions([GENERAL, YOUTH], rules, TEXTS)

    assert all(t.type_condition is None for t in tracks)


def test_priority_inherits_general_condition_when_notice_says_so(
    sample: ExtractionResult,
) -> None:
    rules = [_rule(sample, "R-1", GENERAL.apply_track_id, ELDER)]

    tracks, report = derive_track_conditions([GENERAL, YOUTH, PRIORITY], rules, TEXTS)

    assert _condition(tracks[2]) == ELDER
    assert tracks[2].evidence_clause_ids == ["C-t-0002", "C-t-0009"]
    assert report[2]["inherited_from"] == GENERAL.natural_key


def test_priority_without_sentence_uses_only_its_own_rules(sample: ExtractionResult) -> None:
    rules = [_rule(sample, "R-1", GENERAL.apply_track_id, ELDER)]
    texts = {**TEXTS, "C-t-0002": "미달 시 일반공급으로 전환합니다"}

    tracks, report = derive_track_conditions([GENERAL, YOUTH, PRIORITY], rules, texts)

    assert tracks[2].type_condition is None
    assert report[2]["inherited_from"] is None


def test_priority_uses_own_rules_when_general_has_none(sample: ExtractionResult) -> None:
    rules = [_rule(sample, "R-2", PRIORITY.apply_track_id, SINGLE)]

    tracks, report = derive_track_conditions([GENERAL, YOUTH, PRIORITY], rules, TEXTS)

    assert _condition(tracks[2]) == SINGLE
    assert report[2]["inherited_from"] is None


def _flag(field: str, value: bool) -> dict[str, Any]:
    return {"cmp": "==", "left": {"user": field}, "right": {"const": value, "unit": None}}


def test_newlywed_type_rule_is_used_and_child_age_rule_is_not(sample: ExtractionResult) -> None:
    # 495-v1: 신혼부부·한부모 계층은 유형 규칙과 혼인 기간·자녀 나이 요건 규칙으로 나눈다
    newlywed = _track(4, ApplicantType.NEWLYWED, SupplyClass.GENERAL)
    married = {"all": [_flag("is_married_or_engaged", True), _flag("is_engaged", False)]}
    applicant_type = {"any": [married, _flag("is_engaged", True), _flag("is_single_parent", True)]}
    child_under_7 = {
        "quantify": "any",
        "scope": "HS-child",
        "where": {
            "cmp": "<=",
            "left": {
                "date_diff": {
                    "from": {"member": "birth_date"},
                    "to": {"notice": "notice_date"},
                    "unit": "years",
                }
            },
            "right": {"const": 6, "unit": "years"},
        },
    }
    period = {
        "any": [
            _flag("is_engaged", True),
            {"all": [married, child_under_7]},
            {"all": [_flag("is_single_parent", True), child_under_7]},
        ]
    }
    rules = [
        _rule(sample, "R-1", newlywed.apply_track_id, applicant_type),
        _rule(sample, "R-2", newlywed.apply_track_id, period),
    ]

    tracks, report = derive_track_conditions([YOUTH, newlywed], rules, TEXTS)

    assert _condition(tracks[1]) == applicant_type
    assert report[1]["rule_ids"] == ["R-1"]

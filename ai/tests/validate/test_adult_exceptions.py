"""성년 예외 후처리(872): 계층 예외 경로의 성년 규칙 빼기, 미성년 세대주 예외 유형 맞추기."""

import json
from pathlib import Path

from oinkoink_ai.schema.models import ApplyTrack, Rule
from oinkoink_ai.validate.adult_exceptions import align_adult_exceptions, is_adult_rule

SAMPLE = json.loads(
    (
        Path(__file__).parents[1] / "fixtures" / "extraction_samples" / "jeju-youth-purchase.json"
    ).read_text("utf-8")
)
AGE_19 = {
    "cmp": ">=",
    "left": {
        "date_diff": {
            "from": {"user": "birth_date"},
            "to": {"notice": "notice_date"},
            "unit": "years",
        }
    },
    "right": {"const": 19, "unit": "years"},
}
HEAD = {"cmp": "==", "left": {"user": "is_household_head"}, "right": {"const": True}}
HAS_CHILDREN = {"cmp": "==", "left": {"user": "has_children"}, "right": {"const": True}}


def _exceptions(*types: str) -> dict:
    return {"in": {"user": "minor_head_exception_type"}, "set": list(types)}


def _adult(minor: dict) -> dict:
    return {"any": [AGE_19, {"all": [HEAD, minor]}]}


TIER_TEXT = (
    "주택공급신청자는 성년자(자녀를 부양하거나 직계존속의 사망, 실종신고 및"
    " 행방불명 등으로 형제자매를 부양하여야 하는 세대주인 미성년자를 포함)인"
    " 무주택세대구성원을 말하며 단, 대학생, 청년, 예비신혼부부, 한부모가족은"
    " 성년 자가 아닌 경우에도 신청 가능합니다."
)
TRACKS = [
    ("student", "STUDENT", "대학생"),
    ("youth", "YOUTH", "청년"),
    ("newlywed", "NEWLYWED", "신혼부부·한부모가족"),
    ("elderly", "ELDERLY", "고령자"),
]


def _tracks() -> list[ApplyTrack]:
    base = SAMPLE["apply_track"][0]
    return [
        ApplyTrack.model_validate(
            base
            | {
                "apply_track_id": f"AT-M08-{key}",
                "applicant_type": kind,
                "source_label": label,
                "natural_key": f"{kind}|GENERAL|DEFAULT",
            }
        )
        for key, kind, label in TRACKS
    ]


def _rule(rule_id: str, condition: dict, track: str | None = None) -> Rule:
    natural_key = (
        f"{track.upper()}|GENERAL|DEFAULT|-|APPLY|OTHER_ADULT"
        if track
        else "COMMON|-|APPLY|OTHER_ADULT"
    )
    return Rule.model_validate(
        SAMPLE["rule"][0]
        | {
            "rule_id": rule_id,
            "apply_track_id": f"AT-M08-{track}" if track else None,
            "condition": condition,
            "evidence_clause_ids": ["C-aaaaaaaa-0001"],
            "topic_code": "OTHER_ADULT",
            "natural_key": natural_key,
            "source_label": "성년자",
        }
    )


def _condition(rule: Rule) -> dict:
    return json.loads(rule.model_dump_json(by_alias=True, exclude_none=True))["condition"]


def test_common_adult_rule_copied_only_to_non_exempt_tracks() -> None:
    """887 꼴: 공통 성년 규칙은 예외 계층(대학생·청년·신혼부부·한부모) 밖 경로에만 남는다."""
    rule = _rule("R-aaaaaaaa-B08-01", _adult(_exceptions("HAS_CHILD", "SUPPORTS_SIBLINGS")))

    result = align_adult_exceptions([rule], _tracks(), {"C-aaaaaaaa-0001": TIER_TEXT})

    assert [(r.rule_id, r.apply_track_id, r.natural_key) for r in result.rules] == [
        ("R-aaaaaaaa-B08-01-A1", "AT-M08-elderly", "ELDERLY|GENERAL|DEFAULT|-|APPLY|OTHER_ADULT")
    ]
    assert len(result.marks) == 1


def test_adult_rules_on_exempt_tracks_dropped() -> None:
    """839·963 꼴: 대학생·신혼부부·한부모가족 경로의 성년 규칙은 빼고 고령자 경로는 둔다."""
    minor = _exceptions("HAS_CHILD", "SUPPORTS_SIBLINGS")
    rules = [_rule(f"R-aaaaaaaa-B12-0{n}", _adult(minor), t) for n, t in enumerate(TRACKS_KEYS, 1)]

    result = align_adult_exceptions(rules, _tracks(), {"C-aaaaaaaa-0001": TIER_TEXT})

    assert [r.apply_track_id for r in result.rules] == ["AT-M08-elderly"]


TRACKS_KEYS = [key for key, _, _ in TRACKS]


def test_newlywed_track_kept_when_single_parent_not_exempt() -> None:
    """GH 844 꼴: 예외에 한부모가족이 없으면 신혼부부·한부모가족 경로의 성년 규칙은 둔다."""
    text = TIER_TEXT.replace(", 한부모가족은", "은")
    rule = _rule("R-aaaaaaaa-B04-01", _adult(_exceptions("HAS_CHILD")), "newlywed")

    result = align_adult_exceptions([rule], _tracks(), {"C-aaaaaaaa-0001": text})

    assert [r.apply_track_id for r in result.rules] == ["AT-M08-newlywed"]


def test_old_has_children_branch_becomes_source_types() -> None:
    """645-v1 전 꼴: 「자녀 있음」만 보던 예외를 근거 원문의 세 유형으로 바꾼다."""
    text = (
        "민법상 미성년자는 신청할 수 없습니다. 단, 자녀를 부양하는 세대주,"
        " 형제·자매를 부양하는 세대주, 부 또는 모가 외국인인 한부모가족의"
        " 미성년 세대주는 신청할 수 있습니다."
    )
    rule = _rule("R-aaaaaaaa-B06-01", _adult(HAS_CHILDREN), "elderly")

    result = align_adult_exceptions([rule], _tracks(), {"C-aaaaaaaa-0001": text})

    assert _condition(result.rules[0]) == _adult(
        _exceptions("HAS_CHILD", "SUPPORTS_SIBLINGS", "FOREIGN_PARENT_SINGLE_PARENT")
    )
    assert len(result.marks) == 1


def test_unrelated_or_complete_rules_unchanged() -> None:
    """청년 나이·소득 갈래 규칙은 성년 규칙이 아니고, 원문대로인 성년 규칙은 그대로 둔다."""
    youth = {"all": [{"any": [{"all": [AGE_19, HEAD]}, HAS_CHILDREN]}]}
    complete = _adult(_exceptions("HAS_CHILD", "SUPPORTS_SIBLINGS"))
    rules = [_rule("R-aaaaaaaa-B11-03", youth, "youth"), _rule("R-aaaaaaaa-B06-01", complete)]
    text = "형제자매를 부양하여야 하는 세대주인 미성년자를 포함한 성년자"

    result = align_adult_exceptions(rules, _tracks(), {"C-aaaaaaaa-0001": text})

    assert not is_adult_rule(rules[0])
    assert result.rules == rules
    assert result.marks == []


def test_rule_with_tier_alternatives_kept_on_exempt_track() -> None:
    """963 꼴: 예비신혼·한부모 갈래를 조건에 이미 담은 성년 규칙은 예외 경로라도 둔다."""
    engaged = {"cmp": "==", "left": {"user": "is_engaged"}, "right": {"const": True}}
    condition = {
        "any": [AGE_19, {"all": [HEAD, _exceptions("HAS_CHILD", "SUPPORTS_SIBLINGS")]}, engaged]
    }
    rule = _rule("R-aaaaaaaa-B12-03", condition, "newlywed")

    result = align_adult_exceptions([rule], _tracks(), {"C-aaaaaaaa-0001": TIER_TEXT})

    assert result.rules == [rule]


def test_common_rule_dropped_when_every_track_exempt() -> None:
    """995 꼴: 경로가 모두 예외 계층이면 공통 성년 규칙을 뺀다."""
    rule = _rule("R-aaaaaaaa-B04-01", _adult(_exceptions("HAS_CHILD", "SUPPORTS_SIBLINGS")))
    tracks = [t for t in _tracks() if t.applicant_type != "ELDERLY"]

    result = align_adult_exceptions([rule], tracks, {"C-aaaaaaaa-0001": TIER_TEXT})

    assert result.rules == []
    assert "모든 경로" in result.marks[0]

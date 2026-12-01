"""자격 규칙 값 오류 후처리(874·875·876): 소득 갈래·무주택 완화·결격 누락·0 하한·주민등록 방향."""

import json
from pathlib import Path

from oinkoink_ai.schema.models import ApplyTrack, Rule
from oinkoink_ai.validate.eligibility_rules import align_eligibility_rules

SAMPLE = json.loads(
    (
        Path(__file__).parents[1] / "fixtures" / "extraction_samples" / "jeju-youth-purchase.json"
    ).read_text("utf-8")
)
HEAD = {"cmp": "==", "left": {"user": "is_household_head"}, "right": {"const": True}}
MEMBER = {"cmp": "==", "left": {"user": "is_household_head"}, "right": {"const": False}}
HOUSEHOLD_SUM = {
    "cmp": "<=",
    "left": {"agg": "sum", "member": "monthly_income", "scope": "HS-a-B10-01"},
    "right": {"const": 3000000, "unit": "KRW"},
}
SELF_VALUE = {
    "cmp": "<=",
    "left": {"user": "applicant_monthly_income"},
    "right": {"const": 2000000, "unit": "KRW"},
}
BRANCHES = {"any": [{"all": [HEAD, HOUSEHOLD_SUM]}, {"all": [MEMBER, SELF_VALUE]}]}
HOMELESS = {
    "quantify": "all",
    "scope": "HS-a-B08-01",
    "where": {"cmp": "==", "left": {"member": "owns_house"}, "right": {"const": False}},
}
WHOLE = "가구원수는 세대구성원 전원을 말함. 세대구성원 전원 월평균소득 합이 70% 이하"
SPLIT = "해당 세대의(주택공급신청자가 세대원인 경우 신청자 본인 기준) 월평균소득"
RELAX = "무주택요건 | 양산시의 소형ㆍ저가주택은 무주택으로 간주"
SUBLET = "불법양도·전대행위로 적발된 후 4년이 경과되지 않은 경우 입주자로 선정될 수 없습니다."
CONTRACTED = "신청단지 기계약자 및 그 세대원은 청약신청, 계약체결 불가"


def _tracks(*keys: str) -> list[ApplyTrack]:
    base = SAMPLE["apply_track"][0]
    return [
        ApplyTrack.model_validate(
            base | {"apply_track_id": f"AT-M08-{key}", "natural_key": f"{key.upper()}|G|D"}
        )
        for key in keys
    ]


def _rule(rule_id: str, condition: dict, *, clause: str = "C-a-0001", topic="INCOME") -> Rule:
    return Rule.model_validate(
        SAMPLE["rule"][0]
        | {
            "rule_id": rule_id,
            "apply_track_id": "AT-M08-general",
            "evidence_clause_ids": [clause],
            "condition": condition,
            "topic_code": topic,
            "natural_key": f"GENERAL|G|D|-|APPLY|{topic}",
        }
    )


def _dump(rule: Rule) -> dict:
    assert rule.condition is not None
    return rule.condition.model_dump(mode="json", by_alias=True, exclude_none=True)


def test_member_branch_dropped_when_source_sums_whole_household() -> None:
    """국민임대 21061 꼴: 원문이 세대구성원 전원 합산뿐이면 세대 합산 비교 하나로 바꾼다."""
    rules = [_rule("R-a-B10-02", BRANCHES)]

    result = align_eligibility_rules(rules, _tracks("general"), {"C-a-0001": WHOLE})

    assert _dump(result.rules[0]) == HOUSEHOLD_SUM
    assert len(result.marks) == 1


def test_member_branch_kept_when_source_splits_by_head() -> None:
    """행복주택 꼴: 원문이 세대원이면 본인 기준이라고 나누면 그대로 둔다."""
    rules = [_rule("R-a-B10-02", BRANCHES)]

    texts = {"C-a-0001": f"{WHOLE} {SPLIT}"}
    result = align_eligibility_rules(rules, _tracks("general"), texts)

    assert result.rules == rules


def test_nested_member_branch_dropped() -> None:
    """SH 311965 꼴: 자산 규칙 안 not 아래 소득 갈래도 바꾼다."""
    rules = [_rule("R-a-B04-06", {"any": [{"not": BRANCHES}, HOMELESS]}, topic="ASSET")]

    texts = {"C-a-0001": "주택소유여부, 소득·자산산정은 해당세대(무주택세대구성원 전원)"}
    result = align_eligibility_rules(rules, _tracks("general"), texts)

    assert _dump(result.rules[0]) == {"any": [{"not": HOUSEHOLD_SUM}, HOMELESS]}


def test_homeless_rule_gets_relax_placeholder() -> None:
    """양산 21094 꼴: 무주택 완화 문구가 있으면 주택 소유자는 확인 필요가 되게 자리표시를 둔다."""
    rules = [_rule("R-a-B08-01", HOMELESS, topic="HOUSING")]

    result = align_eligibility_rules(rules, _tracks("general"), {"C-a-0009": RELAX})

    condition = _dump(result.rules[0])
    assert condition["any"][0] == HOMELESS
    assert condition["any"][1]["left"]["user"].startswith("NO_COLUMN|무주택 요건 완화")
    assert result.rules[0].method == "ENGINE"
    assert result.rules[0].certainty == "CONFIRMED"


def test_homeless_rule_kept_without_relax_or_with_other_terms() -> None:
    """완화 문구가 없거나, 무주택 말고 다른 요건이 섞인 규칙은 그대로 둔다."""
    homeless = _rule("R-a-B08-01", HOMELESS, topic="HOUSING")
    mixed = _rule("R-a-B08-02", {"all": [HOMELESS, HOUSEHOLD_SUM]}, topic="HOUSING")

    plain = align_eligibility_rules([homeless], _tracks("general"), {"C-a-0001": WHOLE[:8]})
    relaxed = align_eligibility_rules([mixed], _tracks("general"), {"C-a-0009": RELAX})

    assert plain.rules == [homeless]
    assert relaxed.rules == [mixed]


def test_missing_disqualify_rules_added_per_track() -> None:
    """61210 꼴: 결격 문장이 있는데 규칙이 없으면 경로마다 결격 규칙을 더한다."""
    rules = [_rule("R-a-B08-01", HOMELESS, topic="HOUSING")]
    texts = {"C-a-0003": SUBLET, "C-a-0004": CONTRACTED}

    result = align_eligibility_rules(rules, _tracks("general", "youth"), texts)

    added = result.rules[1:]
    assert [r.rule_id for r in added] == ["R-a-E01", "R-a-E02", "R-a-E03", "R-a-E04"]
    assert [r.apply_track_id for r in added] == ["AT-M08-general", "AT-M08-youth"] * 2
    assert [r.evidence_clause_ids for r in added] == [["C-a-0003"]] * 2 + [["C-a-0004"]] * 2
    assert {r.effect.kind for r in added} == {"CANNOT_APPLY"}
    assert _dump(added[2])["left"] == {"user": "is_currently_public_rental_tenant"}
    assert added[0].natural_key == "GENERAL|G|D|-|APPLY|OTHER_SUBLEASE"


def test_disqualify_rule_not_added_when_present() -> None:
    """그 결격 칸을 읽는 규칙이 이미 있으면 더하지 않는다."""
    sublet = {
        "cmp": "==",
        "left": {"user": "household_has_illegal_sublease_within4_years"},
        "right": {"const": True},
    }
    rules = [_rule("R-a-B08-01", sublet, topic="OTHER_SUBLEASE")]

    result = align_eligibility_rules(rules, _tracks("general"), {"C-a-0003": SUBLET})

    assert result.rules == rules


def test_unsupported_relax_rule_judged() -> None:
    """21018 꼴: 「무주택이거나 완화 자리표시」 미등록 규칙은 판정하게 둔다. 다시 돌려도 같다."""
    placeholder = {
        "cmp": "==",
        "left": {"user": "NO_COLUMN|소형·저가주택만 소유"},
        "right": {"const": True},
    }
    relax = _rule("R-a-B02-02", {"any": [HOMELESS, placeholder]}, topic="HOUSING")
    relax = relax.model_copy(update={"method": "UNSUPPORTED", "certainty": "NEEDS_REVIEW"})

    once = align_eligibility_rules([relax], _tracks("general"), {"C-a-0009": RELAX})
    twice = align_eligibility_rules(once.rules, _tracks("general"), {"C-a-0009": RELAX})

    assert (once.rules[0].method, once.rules[0].certainty) == ("ENGINE", "CONFIRMED")
    assert _dump(once.rules[0]) == _dump(relax)
    assert twice.rules == once.rules
    assert twice.marks == []


def _floor(cmp: str, value: int, column: str = "applicant_monthly_income") -> dict:
    return {"cmp": cmp, "left": {"user": column}, "right": {"const": value, "unit": "KRW"}}


def test_zero_floor_rule_dropped() -> None:
    """국민임대 932 꼴: 소득 칸 `>= 0` 비교뿐인 자격 규칙은 늘 참이라 뺀다."""
    homeless = _rule("R-a-B08-01", HOMELESS, topic="HOUSING")
    floor = _rule("R-a-B02-01", _floor(">=", 0))
    negative = _rule("R-a-B02-02", _floor(">", -1, "household_total_assets"))

    result = align_eligibility_rules([homeless, floor, negative], _tracks("general"), {})

    assert result.rules == [homeless]
    assert len(result.marks) == 2


def test_nonzero_floor_and_mixed_rules_kept() -> None:
    """「소득 있음」(`> 0`)·상한·다른 요건과 섞인 0 하한·칸이 다른 비교는 그대로 둔다."""
    rules = [
        _rule("R-a-B02-01", _floor(">", 0)),
        _rule("R-a-B02-02", SELF_VALUE),
        _rule("R-a-B02-03", {"all": [_floor(">=", 0), HOMELESS]}),
        _rule("R-a-B02-04", _floor(">=", 0, "age")),
        _rule("R-a-B02-05", _floor(">=", 1000000)),
    ]

    result = align_eligibility_rules(rules, _tracks("general"), {})

    assert result.rules == rules


def test_resident_registration_ban_flipped() -> None:
    """든든전세 918 꼴: 「말소·거주불명이면 신청 불가」를 == true로 뽑았으면 == false로 뒤집는다."""
    active = {"cmp": "==", "left": {"user": "is_resident_registration_active"}}
    flipped = _ban_rule("R-a-B20-02", active | {"right": {"const": True}})
    right = _ban_rule("R-a-B20-03", active | {"right": {"const": False}})

    once = align_eligibility_rules([flipped, right], _tracks("general"), {})
    twice = align_eligibility_rules(once.rules, _tracks("general"), {})

    assert _dump(once.rules[0]) == active | {"right": {"const": False}}
    assert once.rules[1] == right
    assert len(once.marks) == 1
    assert twice.rules == once.rules
    assert twice.marks == []


def _ban_rule(rule_id: str, condition: dict) -> Rule:
    data = _rule(rule_id, condition, topic="OTHER").model_dump(mode="json", by_alias=True)
    return Rule.model_validate(data | {"effect": {"kind": "CANNOT_APPLY"}})

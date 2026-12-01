"""모집권역 후처리(870): 권역 제한 공고의 모집권역 규칙을 거주 시·도 규칙으로 바꾼다."""

import json
from pathlib import Path

from oinkoink_ai.schema.models import House, Rule
from oinkoink_ai.validate.recruit_region import align_recruit_regions, find_notice_region

SAMPLE = json.loads(
    (
        Path(__file__).parents[1] / "fixtures" / "extraction_samples" / "jeju-youth-purchase.json"
    ).read_text("utf-8")
)
GROUPS = (
    "* 모집권역 구분 : ❶ 서울·인천·경기 ❷ 대전·세종·충남 ❸ 충북 ❹ 광주·전남·제주 ❺ 전북 "
    "❻ 대구·경북 ❼ 부산·울산·경남 ❽ 강원"
)
TEXTS = {
    "C-aaaaaaaa-0001": "• 입주자모집 공고일 현재 무주택세대구성원으로 주민등록표등본상"
    " 거주하고 있는 모집권역에 한하여 신청 가능",
    "C-aaaaaaaa-0002": GROUPS,
    "C-aaaaaaaa-0003": "2. 주민등록표등본상 거주지 이외 지역에 신청할 경우 무효 처리되오니"
    " 유의하시기 바랍니다.",
}
DAEGU_GYEONGBUK = {"in": {"user": "residence_sido"}, "set": ["대구광역시", "경상북도"]}
PLACEHOLDER = {
    "cmp": "==",
    "left": {"user": "NO_COLUMN|거주지가 신청 주택의 모집권역에 속함"},
    "right": {"const": True},
}
UNIT_GU = {"cmp": "!=", "left": {"user": "residence_sigungu"}, "right": {"unit_attr": "gu"}}


def _rule(rule_id: str, condition: dict, evidence: str, *, kind="ELIGIBLE", method="UNSUPPORTED"):
    base = SAMPLE["rule"][0]
    return Rule.model_validate(
        base
        | {
            "rule_id": rule_id,
            "condition": condition,
            "evidence_clause_ids": [evidence],
            "effect": {"kind": kind},
            "method": method,
            "certainty": "NEEDS_REVIEW",
            "validation_status": "UNRESOLVED" if method == "UNSUPPORTED" else "PASSED",
            "failure_reasons": ["UNSUPPORTED"] if method == "UNSUPPORTED" else None,
            "conflict_group": None,
            "source_label": "입주자격",
        }
    )


def _houses(*addresses: str) -> list[House]:
    return [
        House.model_validate(
            {
                "house_id": f"HO-aaaaaaaa-s1-r0000{i}",
                "notice_version_id": SAMPLE["rule"][0]["notice_version_id"],
                "recruit_unit_id": f"RU-{SAMPLE['rule'][0]['notice_version_id'][3:]}-aaaaaaaa",
                "address": address,
                "validation_status": "PASSED",
                "evidence_clause_ids": ["C-aaaaaaaa-0009"],
                "natural_key": f"H{i}",
            }
        )
        for i, address in enumerate(addresses)
    ]


def _condition(rule: Rule) -> dict:
    return json.loads(rule.model_dump_json(by_alias=True, exclude_none=True))["condition"]


DAEGU_HOUSES = ("대구광역시 동구 국채보상로 861", "경상북도 포항시 남구 오천읍 구정길 6")


def test_placeholder_and_outside_rules_become_residence_sido() -> None:
    """20923 꼴: 모집권역 미등록 자격 규칙과 공급신청서 「거주지 이외 지역 신청 무효」 규칙."""
    placeholder = _rule("R-aaaaaaaa-B04-02", PLACEHOLDER, "C-aaaaaaaa-0001")
    outside = _rule(
        "R-aaaaaaaa-B24-02",
        {
            "cmp": "==",
            "left": {"user": "NO_COLUMN|거주지 이외 지역에 신청"},
            "right": {"const": True},
        },
        "C-aaaaaaaa-0003",
        kind="VOID",
    )

    result = align_recruit_regions([placeholder, outside], _houses(*DAEGU_HOUSES), TEXTS)

    first, second = result.rules
    assert _condition(first) == DAEGU_GYEONGBUK
    assert (first.method, first.validation_status, first.certainty) == (
        "ENGINE",
        "PASSED",
        "CONFIRMED",
    )
    assert first.failure_reasons is None
    assert _condition(second) == {"not": DAEGU_GYEONGBUK}
    assert (second.method, second.effect.kind) == ("ENGINE", "VOID")
    assert len(result.marks) == 2


def test_placeholder_dropped_when_engine_rule_exists() -> None:
    """20929 꼴: 같은 권역 엔진 규칙이 있으면 미등록 규칙을 버리고, 자치구 비교 무효를 권역으로."""
    engine = _rule("R-aaaaaaaa-B01-02", DAEGU_GYEONGBUK, "C-aaaaaaaa-0001", method="ENGINE")
    placeholder = _rule("R-aaaaaaaa-B04-02", PLACEHOLDER, "C-aaaaaaaa-0001")
    unit_gu = _rule("R-aaaaaaaa-B29-01", UNIT_GU, "C-aaaaaaaa-0003", kind="VOID", method="ENGINE")

    result = align_recruit_regions([engine, placeholder, unit_gu], _houses(*DAEGU_HOUSES), TEXTS)

    assert [r.rule_id for r in result.rules] == ["R-aaaaaaaa-B01-02", "R-aaaaaaaa-B29-01"]
    assert result.rules[0] == engine
    assert _condition(result.rules[1]) == {"not": DAEGU_GYEONGBUK}


def test_relaxed_notice_unchanged() -> None:
    """제한 완화 공고(20934 꼴)는 공급신청서 옛 문구가 있어도 그대로 둔다."""
    texts = TEXTS | {
        "C-aaaaaaaa-0004": "• (거주지역) 금회 공고는 거주지역 모집권역 제한을 완화하여 모집합니다."
    }
    rules = [
        _rule("R-aaaaaaaa-B04-02", PLACEHOLDER, "C-aaaaaaaa-0001"),
        _rule("R-aaaaaaaa-B27-01", UNIT_GU, "C-aaaaaaaa-0003", kind="VOID", method="ENGINE"),
    ]

    result = align_recruit_regions(rules, _houses(*DAEGU_HOUSES), texts)

    assert result.rules == rules
    assert result.marks == []


def test_region_undecided_keeps_rules() -> None:
    """주택이 두 권역에 걸치거나 주택이 없으면 권역을 정하지 않는다."""
    rules = [_rule("R-aaaaaaaa-B04-02", PLACEHOLDER, "C-aaaaaaaa-0001")]

    for houses in (_houses("대구광역시 동구 1", "대전광역시 서구 2"), []):
        result = align_recruit_regions(rules, houses, TEXTS)
        assert result.rules == rules
        assert len(result.marks) == 1


def test_find_region_reads_split_group_list() -> None:
    """권역 목록이 두 조항으로 나뉘어도(20929 ❶~❺ / ❻~❽) 묶음을 읽고, 다른 목록은 묶음이 아니다."""
    texts = [
        "* 모집권역 구분 : ❶ 서울·인천·경기 ❷ 대전·세종·충남 ❸ 충북 ❹ 광주·전남·제주 ❺ 전북",
        "❻ 대구·경북 ❼ 부산·울산·경남 ❽ 강원",
        "❶ 서울특별시 거주자 ❷ 그 외 지역 거주자",
    ]

    assert find_notice_region(texts, _houses("경상북도 포항시 1")) == ("대구광역시", "경상북도")
    assert find_notice_region(texts, _houses("서울특별시 강남구 1")) == (
        "서울특별시",
        "인천광역시",
        "경기도",
    )

"""5단계 예상 가점(S15P31A303-275, -270 D25·D26)을 제주 청년매입 샘플로 검사한다.

제주 배점표(R-M08-11~19)는 ① 수급자·한부모 3점(1순위만) ② 부모 무주택 2점 ③-가 본인 장애 2점
③-나 부모 장애 1점 ④ 소득 3점(2순위·3순위 기준이 다름) ⑤ 청약 납입 24·12·6회 3·2·1점이다.
U4-01은 2순위 지원 가능(예상 순위 2)이고 부모 두 명(M1·M2)이 있다.
"""

import copy
import json
from pathlib import Path
from typing import Any

import pytest

from oinkoink_ai.judgment import DetailRequest, DetailResponse, NoticeBundle, judge
from oinkoink_ai.judgment.contract import PointItem, Points, Track
from oinkoink_ai.schema import ExtractionResult

TESTS_DIR = Path(__file__).parents[1]
CASE_DIR = TESTS_DIR / "fixtures" / "judgment_cases"
SAMPLE_DIR = TESTS_DIR / "fixtures" / "extraction_samples"
JEJU_TRACK = "AT-M08-youth-general"


def load_json(path: Path) -> dict:
    return json.loads(path.read_text(encoding="utf-8"))


U4_01 = load_json(CASE_DIR / "U4-01.json")
U4_02 = load_json(CASE_DIR / "U4-02.json")
U4_03 = load_json(CASE_DIR / "U4-03.json")


def jeju_sample() -> dict:
    return use_test_fields(copy.deepcopy(load_json(SAMPLE_DIR / "jeju-youth-purchase.json")))


# 카탈로그에는 사람별 장애·부모 수급 칸이 없어 샘플의 세대원 칸은 판정 불가(`UNSUPPORTED|`)다
# (-414 D1-2). 가점·서류 동작을 보는 이 테스트는 본인 장애(`registered_disabled_relations`에 SELF)를
# 카탈로그 칸 `is_severely_disabled_employment_act`(중증장애인 확인)로, 세대원 칸은 시험용 이름으로
# 바꾼다. 카탈로그에 없는 본인 칸은 확인 필요라(-392) 본인 칸은 카탈로그 키여야 한다. 판정 불가 칸
# (`alive` 등)을 읽는 세대범위 구성원 조건은 뺀다(부모는 늘 세대에 든다)
SELF_DISABLED = {"contains": {"user": "registered_disabled_relations"}, "any_of": ["SELF"]}
TEST_SELF_DISABLED = {
    "cmp": "==",
    "left": {"user": "is_severely_disabled_employment_act"},
    "right": {"const": True},
}
TEST_MEMBER_FIELDS = {
    "UNSUPPORTED|is_disabled": "test_is_disabled",
    "UNSUPPORTED|is_basic_livelihood": "test_is_basic_livelihood",
}


def use_test_fields(sample: dict) -> dict:
    def walk(node: Any) -> None:
        if isinstance(node, dict):
            if node == SELF_DISABLED:
                node.clear()
                node.update(copy.deepcopy(TEST_SELF_DISABLED))
            if node.get("member") in TEST_MEMBER_FIELDS:
                node["member"] = TEST_MEMBER_FIELDS[node["member"]]
            for value in node.values():
                walk(value)
        elif isinstance(node, list):
            for value in node:
                walk(value)

    walk(sample)
    for scope in sample.get("household_scope", []):
        for spec in scope["members"]:
            spec["condition"] = None
    return sample


def build_request(case: dict, facts: dict | None = None, parents: dict | None = None) -> dict:
    """사례 요청에 본인 사실값·부모(M1·M2) 공통 사실값을 더한다."""
    request = copy.deepcopy(case["request"])
    request["person"]["facts"] |= facts or {}
    for member in request["person"]["members"]:
        member["facts"] |= parents or {}
    return request


def run_points(
    case: dict = U4_01,
    sample: dict | None = None,
    facts: dict | None = None,
    parents: dict | None = None,
    **request_update: Any,
) -> tuple[Points | None, Track, DetailResponse]:
    extraction = ExtractionResult.model_validate(sample or jeju_sample())
    request = DetailRequest.model_validate(build_request(case, facts, parents) | request_update)
    response = judge(NoticeBundle.create(extraction), request)
    track = next(t for t in response.tracks if t.apply_track_id == JEJU_TRACK)
    return track.points, track, response


def by_code(points: Points | None) -> dict[str, PointItem]:
    assert points is not None
    return {i.item_code: i for i in points.items}


ALL_FACTS = {"subscription_payment_count": 30, "is_severely_disabled_employment_act": False}
ALL_PARENTS = {"owns_house": False, "test_is_disabled": False}


# ---- 가점 정답 ------------------------------------------------------------


def test_points_all_known() -> None:
    """정답 1: 칸을 모두 아는 2순위. 부모 무주택 2점 + 청약 30회 3점 = 5점, 나머지 0점.
    2순위 기준이라 ① 수급자(1순위만)는 빠지고, ④ 소득은 2순위 규칙(R-M08-15)만 남는다."""
    points, track, _ = run_points(facts=ALL_FACTS, parents=ALL_PARENTS)
    items = by_code(points)

    assert points is not None and track.rank is not None and track.rank.value == 2
    # 항목 순서는 첫 규칙의 원문 순서(source_order)다. 소득 규칙은 원문 앞쪽(순위 기준)에 있다
    assert list(items) == [
        "POINTS_INCOME",
        "POINTS_PARENT_HOUSE",
        "POINTS_DISABLED_SELF",
        "POINTS_DISABLED_PARENT",
        "POINTS_SUBSCRIPTION",
    ]
    assert [(i.state, i.points, i.max_points) for i in items.values()] == [
        ("NOT_MET", 0, 3),
        ("SCORED", 2, 2),
        ("NOT_MET", 0, 2),
        ("NOT_MET", 0, 1),
        ("SCORED", 3, 3),
    ]
    assert (points.applicable, points.total_known, points.max, points.undetermined) == (
        True,
        5,
        None,
        False,
    )
    # 소득 6,800,000원(본인+부모) > 2순위 기준 50%
    assert items["POINTS_INCOME"].rule_ids == ["R-M08-15"]
    subscription = items["POINTS_SUBSCRIPTION"]
    assert subscription.rule_ids == ["R-M08-17", "R-M08-18", "R-M08-19"]
    assert subscription.proof_doc_requirement_ids == ["DR-M08-04"]
    assert subscription.label.startswith("⑤")
    assert subscription.evidence_clause_ids
    assert [a for a in track.fields_to_ask if a.purpose == "POINTS"] == []


def test_points_missing_subscription_count_is_asked() -> None:
    """정답 2: 청약 납입 횟수를 모름(미입력) → ⑤ UNDETERMINED, 물을 칸 ④로 묻는다."""
    points, track, response = run_points(
        facts={"is_severely_disabled_employment_act": False}, parents=ALL_PARENTS
    )
    subscription = by_code(points)["POINTS_SUBSCRIPTION"]

    assert (subscription.state, subscription.points, subscription.max_points) == (
        "UNDETERMINED",
        None,
        3,
    )
    assert subscription.missing_fields == ["subscription_payment_count"]
    assert (subscription.reasons, subscription.main_reason) == (["FIELD_MISSING"], "FIELD_MISSING")
    assert points is not None
    assert (points.total_known, points.undetermined) == (2, True)
    asks = [a for a in track.fields_to_ask if a.purpose == "POINTS"]
    assert [(a.kind, a.field, a.for_rule_ids) for a in asks] == [
        ("FIELD", "subscription_payment_count", ["R-M08-17", "R-M08-18", "R-M08-19"])
    ]
    assert response.fields_to_ask[-1].field == "subscription_payment_count"


def test_points_follow_selected_rank() -> None:
    """정답 3: 신청서에서 고른 순위가 예상 순위보다 앞선다. 1순위면 ① 수급자가 들고 ④ 소득은
    빠진다. 3순위면 ④ 소득은 본인 소득 규칙(R-M08-16)이다."""
    first, _, _ = run_points(facts=ALL_FACTS, parents=ALL_PARENTS, selected={"rank": "1"})
    third, _, _ = run_points(facts=ALL_FACTS, parents=ALL_PARENTS, selected={"rank": "3"})

    assert by_code(first)["POINTS_WELFARE"].state == "NOT_MET"
    assert "POINTS_INCOME" not in by_code(first)
    # 본인 소득 2,800,000원 > 3순위 기준 50%(1인)
    assert by_code(third)["POINTS_INCOME"].rule_ids == ["R-M08-16"]
    assert "POINTS_WELFARE" not in by_code(third)


# ---- 계산 규칙 ------------------------------------------------------------


def test_points_rank_unknown_items_are_undetermined() -> None:
    """예상 순위가 없으면(U4-02, 본인 소득 미입력) 순위가 붙은 항목은 UNDETERMINED이고 묻지
    않는다. 순위는 자격 칸을 답하면 정해진다."""
    points, track, _ = run_points(U4_02, facts=ALL_FACTS, parents=ALL_PARENTS)
    items = by_code(points)

    assert track.rank is not None and track.rank.state == "UNDETERMINED"
    welfare, income = items["POINTS_WELFARE"], items["POINTS_INCOME"]
    assert (welfare.state, welfare.missing_fields, welfare.main_reason) == (
        "UNDETERMINED",
        ["rank"],
        "FIELD_MISSING",
    )
    assert income.rule_ids == ["R-M08-15", "R-M08-16"]
    asks = [a for a in track.fields_to_ask if a.purpose == "POINTS"]
    assert all(set(a.for_rule_ids).isdisjoint({"R-M08-11", "R-M08-15", "R-M08-16"}) for a in asks)


def test_points_not_applicable_or_empty() -> None:
    """선정방식 steps에 POINTS가 없으면 applicable false, 경로 INELIGIBLE(U4-03 나이 초과)이면
    비움."""
    sample = jeju_sample()
    sample["selection_method"][0]["steps"] = ["RANK", "LOTTERY"]
    no_step, track, _ = run_points(sample=sample, facts=ALL_FACTS, parents=ALL_PARENTS)
    ineligible, ineligible_track, _ = run_points(U4_03)

    assert no_step == Points(applicable=False)
    assert [a for a in track.fields_to_ask if a.purpose == "POINTS"] == []
    assert ineligible_track.result == "INELIGIBLE"
    assert ineligible is None


def test_points_exclusive_group_counts_only_the_highest() -> None:
    """공주 ④ "중복 대상은 하나만 인정"(396): 항목별 점수는 그대로고 합계에는 하나만 들어간다."""
    sample = jeju_sample()
    for rule in sample["rule"]:
        if rule.get("points_item") in ("POINTS_DISABLED_SELF", "POINTS_DISABLED_PARENT"):
            rule["points_exclusive_group"] = "③ 장애"
    facts = ALL_FACTS | {"is_severely_disabled_employment_act": True}
    parents = ALL_PARENTS | {"test_is_disabled": True}
    plain, _, _ = run_points(facts=facts, parents=parents)
    grouped, _, _ = run_points(sample=sample, facts=facts, parents=parents)

    assert plain is not None and grouped is not None
    assert by_code(grouped) == by_code(plain)
    assert by_code(grouped)["POINTS_DISABLED_SELF"].points == 2
    assert by_code(grouped)["POINTS_DISABLED_PARENT"].points == 1
    assert plain.total_known is not None
    assert grouped.total_known == plain.total_known - 1


def test_points_max_combination_and_subtraction() -> None:
    """총점(`points_max`)은 공고에 있을 때만, 효과 결합이 있으면 합계를 내지 않는다. 감점은 음수,
    감점 항목 만점은 0이다."""
    sample = jeju_sample()
    sample["selection_method"][0] |= {"points_max": 9, "effect_combination": "SUM_CAPPED"}
    penalty = copy.deepcopy(next(r for r in sample["rule"] if r["rule_id"] == "R-M08-13"))
    penalty |= {
        "rule_id": "R-M08-99",
        "effect": {"kind": "SUBTRACT_POINTS", "value": 1},
        "points_item": "POINTS_PENALTY",
        "points_item_label": "감점 1점",
        "natural_key": "YOUTH|GENERAL|DEFAULT|-|SELECT|POINTS_PENALTY",
        "source_order": 999,
    }
    sample["rule"].append(penalty)
    facts = ALL_FACTS | {"is_severely_disabled_employment_act": True}
    points, _, _ = run_points(sample=sample, facts=facts, parents=ALL_PARENTS)
    penalty_item = by_code(points)["POINTS_PENALTY"]

    assert (penalty_item.state, penalty_item.points, penalty_item.max_points) == ("SCORED", -1, 0)
    assert points is not None
    assert (points.max, points.total_known, points.undetermined) == (9, None, True)


# 평택송화 국민임대 B13-31 「국민임대 최근 1년 이내 계약」 감점 5점과 같은 모양(-678). 제주 공고일은
# 2026-10-02다
RECENT_CONTRACT_PENALTY = {
    "all": [
        {
            "cmp": "<",
            "left": {
                "date_diff": {
                    "from": {"user": "last_national_rental_contract_date"},
                    "to": {"notice": "notice_date"},
                    "unit": "years",
                }
            },
            "right": {"const": 1},
        },
        {"cmp": "==", "left": {"user": "rental_move_reason"}, "right": {"const": "NONE"}},
    ]
}


def sample_with_contract_penalty() -> dict:
    sample = jeju_sample()
    penalty = copy.deepcopy(next(r for r in sample["rule"] if r["rule_id"] == "R-M08-13"))
    penalty |= {
        "rule_id": "R-M08-98",
        "condition": RECENT_CONTRACT_PENALTY,
        "household_scope_id": None,
        "effect": {"kind": "SUBTRACT_POINTS", "value": 5},
        "points_item": "POINTS_RECENT_CONTRACT",
        "points_item_label": "국민임대 최근 1년 이내 계약",
        "natural_key": "YOUTH|GENERAL|DEFAULT|-|SELECT|POINTS_RECENT_CONTRACT",
        "source_order": 998,
    }
    sample["rule"].append(penalty)
    return sample


@pytest.mark.parametrize(
    ("contract", "reason", "state", "points", "total"),
    [
        ("NOT_APPLICABLE", "NONE", "NOT_MET", 0, 5),
        ("NOT_APPLICABLE", None, "NOT_MET", 0, 5),
        ("2026-03-01", "NONE", "SCORED", -5, 0),
        ("UNKNOWN", "NONE", "UNDETERMINED", None, 5),
        ("2015-01-01", "NONE", "NOT_MET", 0, 5),
    ],
    ids=["never-none", "never-unanswered", "within-year", "unknown", "old-contract"],
)
def test_recent_contract_penalty_with_not_applicable(
    contract: str, reason: str | None, state: str, points: int | None, total: int
) -> None:
    """계약한 적 없음(해당 없음)이면 감점 배제 사유와 상관없이 감점하지 않고 사유도 묻지 않는다
    (-678 D1). 1년 이내면 −5점, 계약일 모름이면 미정, 오래된 계약이면 0점이다. 나머지 가점은 5점."""
    field = "last_national_rental_contract_date"
    request = build_request(U4_01, ALL_FACTS, ALL_PARENTS)
    person = request["person"]
    if reason is not None:
        person["facts"]["rental_move_reason"] = reason
    if contract == "NOT_APPLICABLE":
        person["not_applicable_fields"] = [field]
    elif contract == "UNKNOWN":
        person["unknown_fields"] = [*person.get("unknown_fields", []), field]
    else:
        person["facts"][field] = contract
    extraction = ExtractionResult.model_validate(sample_with_contract_penalty())
    response = judge(NoticeBundle.create(extraction), DetailRequest.model_validate(request))
    track = next(t for t in response.tracks if t.apply_track_id == JEJU_TRACK)
    item = by_code(track.points)["POINTS_RECENT_CONTRACT"]

    assert (item.state, item.points, item.max_points) == (state, points, 0)
    assert "rental_move_reason" not in item.missing_fields
    assert track.points is not None and track.points.total_known == total

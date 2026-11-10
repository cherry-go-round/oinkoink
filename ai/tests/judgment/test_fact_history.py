"""프로필 시점별 값(`person.fact_history`, S15P31A303-624)을 규칙 기준일로 골라 판정하는지 본다.

제주 청년매입(U4-01: 공고일 2026-10-02, 판정일 2026-10-20)의 규칙 R-M08-01 조건·기준일만 바꿔
본다. 바탕은 9/3에 월소득 250만 원을 넣고 10/15에 300만 원으로 고친 사람이다(BE ADR 0020).
"""

import copy
import json
from datetime import date
from pathlib import Path
from typing import Any

import pytest

from oinkoink_ai.judgment import DetailRequest, DetailResponse, JudgmentContext, NoticeBundle, judge
from oinkoink_ai.judgment.contract import Condition, FactHistoryEntry, Person, Track
from oinkoink_ai.judgment.fact_history import apply_fact_history, find_fact_entry
from oinkoink_ai.judgment.values import Known
from oinkoink_ai.schema import ExtractionResult

TESTS_DIR = Path(__file__).parents[1]
CASE_DIR = TESTS_DIR / "fixtures" / "judgment_cases"
SAMPLE_DIR = TESTS_DIR / "fixtures" / "extraction_samples"
CASE_PATHS = sorted(CASE_DIR.glob("*.json"))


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


U4_01 = load_json(CASE_DIR / "U4-01.json")
JEJU_TRACK = "AT-M08-youth-general"
RULE_ID = "R-M08-01"
INCOME = "applicant_monthly_income"
INCOME_HISTORY = [
    {"from": "2026-09-03", "state": "ANSWERED", "value": 2500000},
    {"from": "2026-10-15", "state": "ANSWERED", "value": 3000000},
]
INCOME_LIMIT = {
    "cmp": "<=",
    "left": {"user": INCOME},
    "right": {"const": 2700000, "unit": "KRW/month"},
}
NOTICE_DATE = {"notice": "notice_date"}
APPLY_DATE = {"context": "apply_date"}


def fixed(day: str) -> dict:
    return {"const": day}


def build_request(
    fact_history: dict[str, list[dict]],
    facts: dict[str, Any] | None = None,
    unknown: list[str] | None = None,
    **request_update: Any,
) -> dict:
    """U4-01 요청에 지금 값·시점별 값을 넣는다. 지금 값은 가장 늦은 행과 같게 준다(BE와 같다)."""
    request = copy.deepcopy(U4_01["request"])
    person = request["person"]
    person["facts"] = {k: v for k, v in person["facts"].items() if k != INCOME} | (facts or {})
    person["unknown_fields"] = unknown or []
    person["fact_history"] = fact_history
    return request | request_update


def judge_jeju(request: dict, sample: dict | None = None) -> DetailResponse:
    extraction = ExtractionResult.model_validate(sample or build_case_input(U4_01))
    return judge(NoticeBundle.create(extraction), DetailRequest.model_validate(request))


def jeju_track(response: DetailResponse) -> Track:
    return next(t for t in response.tracks if t.apply_track_id == JEJU_TRACK)


def judge_rule(condition: dict, base_date: dict, request: dict) -> Condition:
    """R-M08-01의 조건·기준일만 바꿔 판정한 그 규칙의 조건 결과."""
    sample = build_case_input(U4_01)
    rule = next(r for r in sample["rule"] if r["rule_id"] == RULE_ID)
    rule["condition"] = condition
    rule["base_date"] = base_date
    track = jeju_track(judge_jeju(request, sample))
    return next(c for c in track.conditions if c.rule_id == RULE_ID)


INCOME_REQUEST = build_request({INCOME: INCOME_HISTORY}, facts={INCOME: 3000000})


# ---- 행 고르기 -------------------------------------------------------------


def entry(day: str, state: str = "ANSWERED", value: Any = None) -> FactHistoryEntry:
    return FactHistoryEntry.model_validate({"from": day, "state": state, "value": value})


def test_find_fact_entry_picks_latest_on_or_before_day() -> None:
    """기준일과 같거나 앞인 행 중 가장 늦은 행, 기준일이 첫 행보다 앞이면 첫 행(합의 11/09)."""
    rows = [entry("2026-10-15", value=300), entry("2026-09-03", value=250)]  # 순서에 기대지 않음
    assert find_fact_entry(rows, date(2026, 10, 14)).value == 250
    assert find_fact_entry(rows, date(2026, 10, 15)).value == 300
    assert find_fact_entry(rows, date(2027, 1, 1)).value == 300
    assert find_fact_entry(rows, date(2026, 1, 1)).value == 250
    assert find_fact_entry([], date(2026, 1, 1)) is None


@pytest.mark.parametrize(
    ("state", "in_facts", "in_unknown", "in_not_applicable"),
    [
        ("ANSWERED", True, False, False),
        ("UNKNOWN", False, True, False),
        ("NOT_APPLICABLE", False, False, True),
        ("NOT_ANSWERED", False, False, False),
    ],
)
def test_apply_fact_history_uses_state_of_picked_row(
    state: str, in_facts: bool, in_unknown: bool, in_not_applicable: bool
) -> None:
    """값뿐 아니라 모름·해당 없음·미입력 상태도 그 시점 것을 쓴다. 지금 값의 상태는 지운다."""
    person = Person.model_validate(
        {
            "profile_version": 1,
            "facts": {"other": 1},
            "unknown_fields": [INCOME],
            "history": {"state": "NONE"},
            "fact_history": {
                INCOME: [
                    {
                        "from": "2026-09-03",
                        "state": state,
                        "value": 0 if state == "ANSWERED" else None,
                    },
                    {"from": "2026-10-15", "state": "UNKNOWN"},
                ]
            },
        }
    )
    picked = apply_fact_history(person, date(2026, 10, 1))
    assert (INCOME in picked.facts) is in_facts
    assert (INCOME in picked.unknown_fields) is in_unknown
    assert (INCOME in picked.not_applicable_fields) is in_not_applicable
    assert picked.facts["other"] == 1
    assert picked.fact_history == person.fact_history


def test_person_reads_and_writes_from_key() -> None:
    """`from`은 Python 예약어라 별칭으로 받고 내보낸다. 칸이 없으면 빈 이력이다."""
    person = Person.model_validate(build_request({INCOME: INCOME_HISTORY})["person"])
    assert person.fact_history[INCOME][0].from_ == date(2026, 9, 3)
    assert person.model_dump(mode="json")["fact_history"][INCOME][0]["from"] == "2026-09-03"
    assert Person.model_validate(U4_01["request"]["person"]).fact_history == {}


# ---- 규칙 기준일 -----------------------------------------------------------


def test_rule_reads_value_at_its_fixed_base_date() -> None:
    """9/3 250만 → 10/15 300만. 기준일 10/14는 250만(충족), 10/15는 300만(불충족)이고 조건 표시도
    고른 값이다."""
    before = judge_rule(INCOME_LIMIT, fixed("2026-10-14"), INCOME_REQUEST)
    on = judge_rule(INCOME_LIMIT, fixed("2026-10-15"), INCOME_REQUEST)

    assert (before.result, before.display.user_value) == ("MET", 2500000)
    assert (on.result, on.display.user_value) == ("NOT_MET", 3000000)
    assert before.display.base_date == date(2026, 10, 14)


def test_base_date_before_first_from_reads_first_value() -> None:
    condition = judge_rule(INCOME_LIMIT, fixed("2026-01-01"), INCOME_REQUEST)
    assert (condition.result, condition.display.user_value) == ("MET", 2500000)


def test_notice_and_apply_date_rules_pick_their_own_day() -> None:
    """공고일 기준 규칙은 공고일(10/02) 값, 신청일 기준 규칙은 판정일(10/20) 값 = 최신 값이다."""
    notice = judge_rule(INCOME_LIMIT, NOTICE_DATE, INCOME_REQUEST)
    apply = judge_rule(INCOME_LIMIT, APPLY_DATE, INCOME_REQUEST)

    assert (notice.result, notice.display.user_value) == ("MET", 2500000)
    assert (apply.result, apply.display.user_value) == ("NOT_MET", 3000000)
    assert "TODAY_APPLY" in apply.tags


def test_value_changed_to_unknown_reads_unknown_from_that_day() -> None:
    """10/15에 「모름」으로 바꾼 칸. 그 앞 기준일은 값으로, 그 뒤는 모름(확인 필요)으로 본다."""
    history = {INCOME: [INCOME_HISTORY[0], {"from": "2026-10-15", "state": "UNKNOWN"}]}
    request = build_request(history, unknown=[INCOME])

    before = judge_rule(INCOME_LIMIT, fixed("2026-10-14"), request)
    after = judge_rule(INCOME_LIMIT, APPLY_DATE, request)

    assert (before.result, before.unknown_fields, before.display.user_value) == ("MET", [], 2500000)
    assert (after.result, after.main_reason, after.unknown_fields) == (
        "NEEDS_REVIEW",
        "USER_UNKNOWN",
        [INCOME],
    )
    assert after.display.user_value is None


def test_residence_bundle_reads_address_and_start_date_of_same_day() -> None:
    """거주지 칸은 같은 날부터의 행으로 함께 바뀐다(BE FactHistory 4). 서울 → 10/15 제주 전입.
    공고일(10/02)은 서울·31개월, 판정일(10/20)은 제주·0개월이다. 주소와 기간을 같은 날 값으로
    읽는다."""
    history = {
        "residence_sido": [
            {"from": "2024-03-01", "state": "ANSWERED", "value": "서울특별시"},
            {"from": "2026-10-15", "state": "ANSWERED", "value": "제주특별자치도"},
        ],
        "residence_start_date": [
            {"from": "2024-03-01", "state": "ANSWERED", "value": "2024-03-01"},
            {"from": "2026-10-15", "state": "ANSWERED", "value": "2026-10-15"},
        ],
    }
    request = build_request(
        history,
        facts={
            INCOME: 3000000,
            "residence_sido": "제주특별자치도",
            "residence_start_date": "2026-10-15",
        },
    )

    def lived_in_jeju(until: dict) -> dict:
        months = {
            "date_diff": {"from": {"user": "residence_start_date"}, "to": until, "unit": "months"}
        }
        return {
            "all": [
                {
                    "cmp": "==",
                    "left": {"user": "residence_sido"},
                    "right": {"const": "제주특별자치도"},
                },
                {"cmp": ">=", "left": months, "right": {"const": 6, "unit": "months"}},
            ]
        }

    notice = judge_rule(lived_in_jeju(NOTICE_DATE), NOTICE_DATE, request)
    apply = judge_rule(lived_in_jeju(APPLY_DATE), APPLY_DATE, request)

    assert [(p.user_value, p.result) for p in notice.display.parts] == [
        ("서울특별시", "NOT_MET"),
        (31, "MET"),
    ]
    assert [(p.user_value, p.result) for p in apply.display.parts] == [
        ("제주특별자치도", "MET"),
        (0, "NOT_MET"),
    ]
    assert notice.result == apply.result == "NOT_MET"


# ---- 규칙 밖 · 공고 답 · 이력 없음 ----------------------------------------


def test_reads_outside_rules_pick_notice_date() -> None:
    """맥락은 공고일 값으로 시작한다. 경로 식별(유형 구분 조건)도 공고일 값으로 계산한다."""
    extraction = ExtractionResult.model_validate(build_case_input(U4_01))
    ctx = JudgmentContext.create(extraction, DetailRequest.model_validate(INCOME_REQUEST))
    assert ctx.fact_date == date(2026, 10, 2)
    assert ctx.self_subject.get_fact(INCOME) == Known(2500000)
    assert ctx.with_fact_date(ctx.judge_date).self_subject.get_fact(INCOME) == Known(3000000)

    sample = build_case_input(U4_01)
    sample["apply_track"][0]["type_condition"] = INCOME_LIMIT
    identification = jeju_track(judge_jeju(INCOME_REQUEST, sample)).identification
    assert identification.id_status == "MATCH"
    assert identification.display is not None and identification.display.user_value == 2500000


def test_notice_answer_wins_over_history_on_every_base_date() -> None:
    """같은 칸이면 공고 전용 답이 앞선다(-392 D3). 시점별 값에서도 그 칸을 뺀다."""
    request = INCOME_REQUEST | {"notice_answers": {"facts": {INCOME: 2600000}}}
    for base_date in (fixed("2026-10-14"), APPLY_DATE):
        condition = judge_rule(INCOME_LIMIT, base_date, request)
        assert (condition.result, condition.display.user_value) == ("MET", 2600000)


def _build_same_history(person: dict) -> dict[str, list[dict]]:
    """지금 값과 같은 행 2개짜리 이력. 고르는 날과 상관없이 지금 값이 나와야 한다."""
    rows: dict[str, list[dict]] = {}
    states = [(k, "ANSWERED", v) for k, v in person["facts"].items() if v is not None]
    states += [(k, "UNKNOWN", None) for k in person.get("unknown_fields", [])]
    states += [(k, "NOT_APPLICABLE", None) for k in person.get("not_applicable_fields", [])]
    for key, state, value in states:
        row = {"state": state} | ({"value": value} if state == "ANSWERED" else {})
        rows[key] = [{"from": "2020-01-01"} | row, {"from": "2026-10-01"} | row]
    return rows


@pytest.mark.parametrize("path", CASE_PATHS, ids=[p.stem for p in CASE_PATHS])
def test_history_equal_to_current_values_keeps_response(path: Path) -> None:
    """이력 칸이 와도 값이 지금과 같으면 응답이 하나도 바뀌지 않는다(U4·MT 정답 12건)."""
    case = load_json(path)
    extraction = ExtractionResult.model_validate(build_case_input(case))
    plain = DetailRequest.model_validate(case["request"])
    request = copy.deepcopy(case["request"])
    request["person"]["fact_history"] = _build_same_history(request["person"])
    with_history = DetailRequest.model_validate(request)
    assert with_history.person.fact_history

    expected = judge(NoticeBundle.create(extraction), plain).model_dump(mode="json")
    actual = judge(NoticeBundle.create(extraction), with_history).model_dump(mode="json")
    assert actual == expected

"""적용 대상 조건 `applies`(S15P31A303-386)와 모집단위별 결과(`unit_attr`, -270 D20)를
샘플로 검사한다.

샘플 임대조건·일정에는 조건식(`applies_if`)이 없고 키(`applies_if_key`)만 있다. 제주 청년매입은
`RANK=1`·`RANK=2,3`, 행복주택(SH428) 청년은 `INCOME=PRESENT`·`INCOME=NONE`, 행복주택 신청 일정은
`CHANNEL=ONLINE`·`CHANNEL=VISIT`다. `unit_attr` 규칙은 샘플에 없어 테스트용으로 붙인다.
"""

import copy
import json
from pathlib import Path
from typing import Any

from oinkoink_ai.judgment import DetailRequest, DetailResponse, NoticeBundle, judge
from oinkoink_ai.judgment.contract import Track
from oinkoink_ai.schema import ExtractionResult

TESTS_DIR = Path(__file__).parents[1]
CASE_DIR = TESTS_DIR / "fixtures" / "judgment_cases"
SAMPLE_DIR = TESTS_DIR / "fixtures" / "extraction_samples"
YOUTH = "AT-SH428-youth-general"
UNITS = ["RU-SH428-dh-honorhills", "RU-SH428-gangdong-11"]


def load_json(path: Path) -> dict:
    return json.loads(path.read_text(encoding="utf-8"))


def build_case_input(case: dict) -> dict:
    """바탕 샘플에 patch를 입힌 판정 입력. test_cases.py(182)와 같은 규칙이다."""
    sample = copy.deepcopy(load_json(SAMPLE_DIR / f"{case['base']}.json"))
    for kind, ops in case["patch"].items():
        key = f"{kind}_id"
        rows = [r for r in sample.get(kind, []) if r[key] not in ops.get("remove", [])]
        for new in ops.get("replace", []):
            rows[[r[key] for r in rows].index(new[key])] = new
        sample[kind] = rows + ops.get("add", [])
    return sample


U4_01 = load_json(CASE_DIR / "U4-01.json")
U4_02 = load_json(CASE_DIR / "U4-02.json")
MT_01 = load_json(CASE_DIR / "MT-01.json")


def run(case: dict, sample: dict | None = None, **request_update: Any) -> DetailResponse:
    extraction = ExtractionResult.model_validate(sample or build_case_input(case))
    request = DetailRequest.model_validate(case["request"] | request_update)
    return judge(NoticeBundle.create(extraction), request)


def applies_of(response: DetailResponse) -> dict[str, tuple[str, list[str]]]:
    return {a.id: (a.applies, a.missing_fields) for a in response.applies}


def find_track(response: DetailResponse, track_id: str) -> Track:
    return next(t for t in response.tracks if t.apply_track_id == track_id)


# ---- applies ---------------------------------------------------------------


def test_rank_key_follows_expected_or_selected_rank() -> None:
    """제주: 예상 2순위면 `RANK=2,3` 행이 해당. 신청서에서 1순위를 고르면 `RANK=1` 행이 해당.
    순위를 모르면(U4-02) 둘 다 모름 + 빠진 칸 rank."""
    assert applies_of(run(U4_01)) == {
        "RC-M08-rank1": ("FALSE", []),
        "RC-M08-rank23": ("TRUE", []),
    }
    assert applies_of(run(U4_01, selected={"rank": "1"}))["RC-M08-rank1"] == ("TRUE", [])
    assert applies_of(run(U4_02)) == {
        "RC-M08-rank1": ("UNKNOWN", ["rank"]),
        "RC-M08-rank23": ("UNKNOWN", ["rank"]),
    }


def test_income_key_reads_my_monthly_income() -> None:
    """행복주택 청년: 본인 월소득(`applicant_monthly_income`, -414)이 있으면 `INCOME=PRESENT`,
    0이면 `INCOME=NONE`, 없거나 모르면 모름. 늘 적용(ALL) 행과 사람 조건이 아닌 일정
    키(CHANNEL)는 싣지 않는다."""
    with_income = run(MT_01)
    person = copy.deepcopy(MT_01["request"]["person"])
    person["facts"]["applicant_monthly_income"] = 0
    no_income = run(MT_01, person=person)
    person["facts"].pop("applicant_monthly_income")
    missing = run(MT_01, person=person)
    person["unknown_fields"] = ["applicant_monthly_income"]
    unknown = run(MT_01, person=person)

    assert applies_of(with_income) == {
        "RC-SH428-02": ("TRUE", []),
        "RC-SH428-03": ("FALSE", []),
    }
    assert applies_of(no_income)["RC-SH428-03"] == ("TRUE", [])
    assert applies_of(missing)["RC-SH428-02"] == ("UNKNOWN", ["applicant_monthly_income"])
    assert applies_of(unknown)["RC-SH428-02"] == ("UNKNOWN", ["applicant_monthly_income"])
    assert {a.object for a in with_income.applies} == {"RENT_CONDITION"}


def test_condition_expression_comes_first() -> None:
    """행에 조건식이 있으면 키보다 조건식으로 계산한다."""
    sample = build_case_input(U4_01)
    row = next(r for r in sample["rent_condition"] if r["rent_condition_id"] == "RC-M08-rank1")
    row["applies_if"] = {
        "cmp": ">=",
        "left": {"user": "applicant_monthly_income"},
        "right": {"const": 2_000_000},
    }
    person = copy.deepcopy(U4_01["request"]["person"])
    person["facts"].pop("applicant_monthly_income")

    assert applies_of(run(U4_01, sample))["RC-M08-rank1"] == ("TRUE", [])
    assert applies_of(run(U4_01, sample, person=person))["RC-M08-rank1"] == (
        "UNKNOWN",
        ["applicant_monthly_income"],
    )


def test_unknown_keys_are_not_listed() -> None:
    """모르는 키·값이 맞지 않는 키(`RANK=A`, `INCOME=LOW`)는 판단하지 않는다."""
    sample = build_case_input(U4_01)
    rows = {r["rent_condition_id"]: r for r in sample["rent_condition"]}
    rows["RC-M08-rank1"]["applies_if_key"] = "RANK=A"
    rows["RC-M08-rank23"]["applies_if_key"] = "OWNER=SH"

    assert run(U4_01, sample).applies == []


# ---- 모집단위별 결과 (unit_attr) ---------------------------------------------


def youth_sample_with_unit_rule(attr: str = "name", value: str | None = None) -> dict:
    """행복주택 청년 경로에 「모집단위 칸 == 첫 모집단위 값」 필수 규칙을 붙인다. 통과 조건형
    자가 확인 규칙은 -392에서 확인 필요가 되므로(D1), 청년 경로가 지원 가능하도록 여기서는 뺀다."""
    sample = build_case_input(MT_01)
    sample["rule"] = [r for r in sample["rule"] if r["method"] != "SELF_CHECK"]
    first = next(u for u in sample["recruit_unit"] if u["recruit_unit_id"] == UNITS[0])
    base = next(
        r
        for r in sample["rule"]
        if r["apply_track_id"] == YOUTH
        and r["effect"]["kind"] == "ELIGIBLE"
        and r.get("scope_unit") is None
        and r.get("household_scope_id") is None
        and r["method"] == "ENGINE"
    )
    rule = copy.deepcopy(base)
    rule |= {
        "rule_id": "R-SH428-unit",
        "natural_key": "YOUTH|GENERAL|DEFAULT|-|APPLY|UNIT_TEST",
        "condition": {
            "cmp": "==",
            "left": {"unit_attr": attr},
            "right": {"const": value if value is not None else first[attr]},
        },
        "conflict_group": None,
        "certainty": "CONFIRMED",
        "validation_status": "PASSED",
        "failure_reasons": None,
    }
    sample["rule"].append(rule)
    return sample


def test_unit_attr_splits_unit_results_and_n_of_m() -> None:
    """모집단위 칸 규칙으로 모집단위 결과가 갈리면 n/m이 1/2다. 경로 결과는 최선
    모집단위(지원 가능), 조건 목록도 그 모집단위로 계산한 것이다."""
    response = run(MT_01, youth_sample_with_unit_rule(), my_apply_track_id=YOUTH)
    track = find_track(response, YOUTH)

    assert [(u.recruit_unit_id, u.result) for u in track.units] == [
        (UNITS[0], "ELIGIBLE"),
        (UNITS[1], "INELIGIBLE"),
    ]
    assert track.result == "ELIGIBLE"
    assert next(c for c in track.conditions if c.rule_id == "R-SH428-unit").result == "MET"
    assert (response.notice.eligible_count, response.notice.total_count) == (1, 2)


def test_selected_recruit_unit_decides_track() -> None:
    """신청서에서 모집단위를 골랐으면 그 모집단위 결과가 경로 결과다."""
    response = run(
        MT_01,
        youth_sample_with_unit_rule(),
        my_apply_track_id=YOUTH,
        selected={"recruit_unit": UNITS[1]},
    )
    track = find_track(response, YOUTH)

    assert track.result == "INELIGIBLE"
    assert next(c for c in track.conditions if c.rule_id == "R-SH428-unit").result == "NOT_MET"
    assert (response.notice.eligible_count, response.notice.total_count) == (1, 2)


def test_unit_attr_without_value_or_unknown_name() -> None:
    """공고에 모집단위 칸 값이 없으면 근거 없음, 모르는 칸 이름이면 판정 불가(둘 다 확인 필요)."""
    sample = youth_sample_with_unit_rule("gu", "강동구")
    for unit in sample["recruit_unit"]:
        unit["gu"] = None
    no_value = find_track(run(MT_01, sample, my_apply_track_id=YOUTH), YOUTH)
    unknown_name = find_track(
        run(MT_01, youth_sample_with_unit_rule("floor", "1"), my_apply_track_id=YOUTH), YOUTH
    )

    condition = next(c for c in no_value.conditions if c.rule_id == "R-SH428-unit")
    assert (condition.result, condition.main_reason) == ("NEEDS_REVIEW", "NO_EVIDENCE")
    condition = next(c for c in unknown_name.conditions if c.rule_id == "R-SH428-unit")
    assert (condition.result, condition.main_reason) == ("NEEDS_REVIEW", "UNSUPPORTED")
    # 1순위 묶음이 확인 필요가 되어 지원 가능을 내지 못한다. 두 모집단위 결과가 같다
    assert unknown_name.result != "ELIGIBLE"
    assert len({u.result for u in unknown_name.units}) == 1

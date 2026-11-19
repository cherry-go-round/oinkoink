"""판정 엔진 `judge()`(S15P31A303-272)를 judgment_cases 정답 전체와 단위 케이스로 검사한다.

정답으로 보는 칸은 judgment_cases README 「정답으로 보는 칸과 빼는 칸」이다. 여러 경로 정답(MT)은
경로 식별(`identification`)도 정답이다. `display`(사유 문구 재료)는 정답 칸이 아니라 단위 케이스로
본다. 정답 파일을 더하면 테스트 코드를 고치지 않아도 CI `ai-test`에서 돈다(238).
"""

import copy
import json
from datetime import date
from pathlib import Path
from typing import Any

import pytest

from oinkoink_ai.judgment import (
    ENGINE_VERSION,
    DetailRequest,
    DetailResponse,
    NoticeBundle,
    judge,
)
from oinkoink_ai.judgment.context import apply_notice_answers
from oinkoink_ai.judgment.contract import BatchRequest, Condition, Track
from oinkoink_ai.judgment.engine import build_batch_item, create_detail_request
from oinkoink_ai.schema import SCHEMA_VERSION, ExtractionResult

TESTS_DIR = Path(__file__).parents[1]
CASE_DIR = TESTS_DIR / "fixtures" / "judgment_cases"
SAMPLE_DIR = TESTS_DIR / "fixtures" / "extraction_samples"
CASE_PATHS = sorted(CASE_DIR.glob("*.json"))
TRACK_KEYS = (
    "result",
    "best_scope_unit",
    "main_reason",
    "scope_units",
    "fields_to_ask",
    "rank",
    "check_guides",
)
IDENTIFICATION_KEYS = {"id_status", "used_fields", "missing_fields", "evidence_clause_ids"}
CONDITION_KEYS = (
    "result",
    "reasons",
    "main_reason",
    "tags",
    "evidence_clause_ids",
    "counted",
    "scope_unit",
)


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


def run_case(case: dict, sample: dict | None = None, **request_update: Any) -> DetailResponse:
    extraction = ExtractionResult.model_validate(sample or build_case_input(case))
    request = DetailRequest.model_validate(case["request"] | request_update)
    return judge(NoticeBundle.create(extraction), request)


def pick_condition_keys(condition: Condition) -> dict:
    return condition.model_dump(include=set(CONDITION_KEYS))


def pick_track_keys(track: Track, with_identification: bool) -> dict:
    # 경로 식별의 display는 조건 display처럼 정답 칸이 아니라 단위 케이스로 본다(-284)
    keys: dict = {k: True for k in TRACK_KEYS}
    if with_identification:
        keys["identification"] = IDENTIFICATION_KEYS
    return track.model_dump(include=keys) | {
        "conditions": [pick_condition_keys(c) for c in track.conditions]
    }


def list_diffs(path: str, answer: Any, actual: Any) -> list[str]:
    """정답과 다른 칸을 `경로: 정답 X, 결과 Y` 줄로 모은다. 길이가 다른 목록은 통째로 싣는다."""
    if isinstance(answer, dict) and isinstance(actual, dict):
        return [
            line
            for key in sorted(answer.keys() | actual.keys())
            for line in list_diffs(f"{path}.{key}", answer.get(key), actual.get(key))
        ]
    if isinstance(answer, list) and isinstance(actual, list) and len(answer) == len(actual):
        return [
            line
            for i, (a, b) in enumerate(zip(answer, actual, strict=True))
            for line in list_diffs(f"{path}[{i}]", a, b)
        ]
    return [] if answer == actual else [f"{path}: 정답 {answer!r}, 결과 {actual!r}"]


def list_track_diffs(prefix: str, actual: Track, answer: Track, multi_track: bool) -> list[str]:
    """조건은 순서대로 비교하고, 줄에는 정답 조건의 규칙 id를 단다."""
    actual_keys = pick_track_keys(actual, multi_track)
    answer_keys = pick_track_keys(answer, multi_track)
    actual_conditions = actual_keys.pop("conditions")
    answer_conditions = answer_keys.pop("conditions")
    diffs = list_diffs(prefix, answer_keys, actual_keys)
    if len(actual_conditions) != len(answer_conditions):
        return [
            *diffs,
            f"{prefix}.conditions: 정답 {[c.rule_id for c in answer.conditions]}, "
            f"결과 {[c.rule_id for c in actual.conditions]}",
        ]
    for condition, answer_condition, actual_condition in zip(
        answer.conditions, answer_conditions, actual_conditions, strict=True
    ):
        path = f"{prefix}.conditions[{condition.rule_id}]"
        diffs += list_diffs(path, answer_condition, actual_condition)
    return diffs


# ---- 정답 파일 ------------------------------------------------------------


@pytest.mark.parametrize("path", CASE_PATHS, ids=[p.stem for p in CASE_PATHS])
def test_judge_matches_answers(path: Path) -> None:
    case = load_json(path)
    case_id = case["case_id"]
    sample = build_case_input(case)
    # 운영 경로는 gate가 버전을 막는다. judge()를 바로 부르는 여기서는 직접 보고, 건너뛰지 않는다
    schema_version = sample["notice_version"][0]["schema_version"]
    if schema_version != SCHEMA_VERSION:
        pytest.fail(f"{case_id}: schema_version {schema_version} ≠ 엔진 {SCHEMA_VERSION}")

    response = run_case(case, sample)
    expected = DetailResponse.model_validate(case["expected"])
    multi_track = case_id.startswith("MT-")
    diffs = list_diffs(
        f"{case_id} / notice", expected.notice.model_dump(), response.notice.model_dump()
    )
    diffs += list_diffs(
        f"{case_id} / fields_to_ask",
        [a.model_dump() for a in expected.fields_to_ask],
        [a.model_dump() for a in response.fields_to_ask],
    )
    actual_track_ids = [t.apply_track_id for t in response.tracks]
    answer_track_ids = [t.apply_track_id for t in expected.tracks]
    if actual_track_ids != answer_track_ids:
        diffs.append(f"{case_id} / tracks: 정답 {answer_track_ids}, 결과 {actual_track_ids}")
    else:
        for actual, answer in zip(response.tracks, expected.tracks, strict=True):
            prefix = f"{case_id} / {answer.apply_track_id}"
            diffs += list_track_diffs(prefix, actual, answer, multi_track)
    assert response.judged is not None and expected.judged is not None
    if response.judged.engine_version != ENGINE_VERSION:
        diffs.append(
            f"{case_id} / judged.engine_version: 엔진 {ENGINE_VERSION}, "
            f"결과 {response.judged.engine_version}"
        )
    diffs += list_diffs(
        f"{case_id} / judged",
        expected.judged.model_dump(exclude={"engine_version"}),
        response.judged.model_dump(exclude={"engine_version"}),
    )
    if diffs:
        pytest.fail("\n".join(diffs), pytrace=False)


@pytest.mark.parametrize("path", CASE_PATHS, ids=[p.stem for p in CASE_PATHS])
def test_judge_leaves_extraction_unchanged(path: Path) -> None:
    """판정 API는 캐시한 추출 결과 하나를 여러 요청이 같이 읽는다(-364). 판정이 바꾸면 안 된다."""
    case = load_json(path)
    extraction = ExtractionResult.model_validate(build_case_input(case))
    before = extraction.model_dump(mode="json")
    request = DetailRequest.model_validate(case["request"])

    first = judge(NoticeBundle.create(extraction), request)
    second = judge(NoticeBundle.create(extraction), request)

    assert extraction.model_dump(mode="json") == before
    assert first == second


# ---- 단위 케이스 ----------------------------------------------------------
# 제주 청년매입(U4-01, 경로 1개)과 행복주택(MT-02, 경로 10개)을 바탕으로 입력만 바꿔 본다

U4_01 = load_json(CASE_DIR / "U4-01.json")
U4_08 = load_json(CASE_DIR / "U4-08.json")
MT_02 = load_json(CASE_DIR / "MT-02.json")
JEJU_TRACK = "AT-M08-youth-general"
YOUTH, UNIVERSITY = "AT-SH428-youth-general", "AT-SH428-university-general"


def jeju_sample(**changes: Any) -> dict:
    sample = build_case_input(U4_01)
    sample.update(changes)
    return sample


def catalog_sample(case: dict) -> dict:
    """세대범위 구성원 조건을 뺀 샘플. 원래 조건의 옛 칸(`alive` 등)은 판정 불가라(-414 D1-2)
    세대원 합계·기준표 재료를 볼 때 쓴다."""
    sample = build_case_input(case)
    for scope in sample["household_scope"]:
        for spec in scope["members"]:
            spec["condition"] = None
    return sample


def find_track(response: DetailResponse, track_id: str) -> Track:
    return next(t for t in response.tracks if t.apply_track_id == track_id)


def find_condition(track: Track, rule_id: str) -> Condition:
    return next(c for c in track.conditions if c.rule_id == rule_id)


def test_rank_without_rank_rules_follows_selection_steps() -> None:
    """순위 부여 규칙이 없는 경로(D21 ③~⑥)."""
    sample = jeju_sample()
    sample["rule"] = [r for r in sample["rule"] if r["effect"]["kind"] != "ASSIGN_RANK"]
    method = sample["selection_method"][0]

    def rank_of(steps: list[str] | None) -> str | None:
        changed = copy.deepcopy(sample)
        changed["selection_method"] = [] if steps is None else [method | {"steps": steps}]
        rank = find_track(run_case(U4_01, changed), JEJU_TRACK).rank
        return None if rank is None else rank.state

    assert rank_of(["RANK", "POINTS", "LOTTERY"]) == "UNDETERMINED"
    assert rank_of(["LOTTERY"]) == "LOTTERY"
    assert rank_of(["APPLY_ORDER"]) == "NO_RANK_STEP"
    assert rank_of(None) is None


def test_ineligible_track_rank_is_none() -> None:
    response = run_case(load_json(CASE_DIR / "U4-03.json"))
    assert find_track(response, JEJU_TRACK).rank.model_dump(include={"state"}) == {"state": "NONE"}


@pytest.mark.parametrize(
    ("type_condition", "id_status", "missing"),
    [
        (
            {"cmp": "==", "left": {"user": "is_married_or_engaged"}, "right": {"const": False}},
            "MATCH",
            [],
        ),
        (
            {"cmp": "==", "left": {"user": "is_married_or_engaged"}, "right": {"const": True}},
            "NO_MATCH",
            [],
        ),
        (
            {"cmp": "==", "left": {"user": "no_such"}, "right": {"const": 1}},
            "NEED_USER_INFO",
            ["no_such"],
        ),
        (
            {"cmp": "==", "left": {"unit_attr": "region_code"}, "right": {"const": 1}},
            "NEED_NOTICE_CHECK",
            [],
        ),
    ],
)
def test_identification_does_not_narrow_judgment(
    type_condition: dict, id_status: str, missing: list[str]
) -> None:
    """식별 결과 4종(D22). 식별이 어떻든 경로 판정은 같고, 정보 부족이면 식별 칸을 먼저 묻는다."""
    sample = jeju_sample()
    sample["apply_track"][0]["type_condition"] = type_condition
    response = run_case(U4_01, sample)
    track = find_track(response, JEJU_TRACK)

    assert track.identification.id_status == id_status
    batch = build_batch_item(response.judged.notice_version_id, response)
    summary = next(t for t in batch.tracks_summary if t.apply_track_id == JEJU_TRACK)
    assert summary.id_status == id_status
    assert track.identification.missing_fields == missing
    # 유형 구분 조건이 읽은 사람 칸. 모집단위 속성(unit_attr)은 사람 칸이 아니다
    left = type_condition["left"]
    assert track.identification.used_fields == ([left["user"]] if "user" in left else [])
    assert track.result == "ELIGIBLE"
    if missing:
        first = track.fields_to_ask[0]
        assert (first.order, first.purpose, first.field, first.for_rule_ids) == (
            1,
            "TRACK_ID",
            "no_such",
            [],
        )
        assert response.fields_to_ask[0].apply_track_ids == [JEJU_TRACK]
    else:
        assert [a for a in track.fields_to_ask if a.purpose != "POINTS"] == []


def test_my_apply_track_narrows_notice_asks_only() -> None:
    """내 신청 경로는 판정 범위를 줄이지 않고 공고 단위 물을 칸만 그 경로로 좁힌다(D24·D30)."""
    response = run_case(MT_02, my_apply_track_id=YOUTH)

    assert len(response.tracks) == 10
    assert [(a.field, a.apply_track_ids) for a in response.fields_to_ask] == [
        ("applicant_monthly_income", [YOUTH]),
        ("residence_sigungu", [YOUTH]),
        ("workplace_sigungu", [YOUTH]),
    ]
    assert response.notice.model_dump(include={"total_count", "best_apply_track_id"}) == {
        "total_count": 2,
        "best_apply_track_id": YOUTH,
    }


def test_unknown_my_apply_track_is_ignored() -> None:
    assert run_case(MT_02, my_apply_track_id="AT-unknown") == run_case(MT_02)


def test_my_apply_track_wins_tie() -> None:
    """결과가 같으면 내 신청 경로가 대표(D23). 공고 순서·MATCH보다 앞선다."""
    response = run_case(MT_02, my_apply_track_id=UNIVERSITY)
    assert response.notice.best_apply_track_id == UNIVERSITY


def test_self_check_rules_are_not_asked() -> None:
    """자가 확인 질문은 없어졌다(-392). 통과 조건형 자가 확인 규칙(SH 소득 업무 기간 등)은 묻지 않고
    확인 필요(UNSUPPORTED)다(D1)."""
    track = find_track(run_case(MT_02), YOUTH)

    assert all(
        a.kind in ("FIELD", "MEMBER_FIELD", "SELECTED", "HISTORY") for a in track.fields_to_ask
    )
    for rule_id in ("R-SH428-12", "R-SH428-16"):
        condition = find_condition(track, rule_id)
        assert (condition.result, condition.reasons, condition.counted) == (
            "NEEDS_REVIEW",
            ["UNSUPPORTED"],
            True,
        )
    assert track.check_guides == []


def test_eligible_track_does_not_ask_lower_ranks() -> None:
    """지원 가능한 묶음보다 낮은 순위 묶음의 칸은 묻지 않는다(D15). MT-01 청년은 1순위 지원 가능이고
    2순위 규칙에 빠진 칸이 있다. 1순위를 막는 통과 조건형 자가 확인 규칙(-392 D1)은 뺀다."""
    case = load_json(CASE_DIR / "MT-01.json")
    sample = build_case_input(case)
    sample["rule"] = [r for r in sample["rule"] if r["method"] != "SELF_CHECK"]
    track = find_track(run_case(case, sample), YOUTH)
    assert find_condition(track, "R-SH428-18").result == "NEEDS_INPUT"
    assert track.fields_to_ask == []


# ---- display (D18) --------------------------------------------------------


def test_display_single_comparison() -> None:
    track = find_track(run_case(U4_08), JEJU_TRACK)
    display = find_condition(track, "R-M08-01").display

    assert display.target == "SELF"
    assert display.user_value is False
    assert display.threshold.model_dump() == {"op": "==", "value": False, "unit": None, "ref": None}
    assert display.base_date == date(2026, 10, 2)
    assert display.parts == [] and display.member_ids == []


def test_display_parts_and_members() -> None:
    """합계 비교 여럿: 부분마다 사용자 값·기준값·결과, 빠진 합계는 사용자 값을 비운다."""
    track = find_track(run_case(U4_08, catalog_sample(U4_08)), JEJU_TRACK)
    display = find_condition(track, "R-M08-09").display

    assert display.target == "HOUSEHOLD"
    assert display.member_ids == ["M1", "M2"]
    assert display.user_value is None and display.threshold is None
    assert [(p.field, p.agg, p.user_value, p.threshold.value, p.result) for p in display.parts] == [
        ("monthly_income", "sum", None, 8168429, "NEEDS_INPUT"),
        ("total_assets", "sum", 300000000, 345000000, "MET"),
        ("car_value", "max", 20000000, 45420000, "MET"),
    ]
    assert display.parts[0].threshold.unit == "KRW/month"


def test_display_computed_age_and_flipped_operator() -> None:
    """사용자 값은 비교에 쓴 계산값(만 나이)이다. 기준값이 왼쪽이면 오른쪽으로 옮기고 부호를
    뒤집는다."""
    sample = jeju_sample()
    rule = next(r for r in sample["rule"] if r["rule_id"] == "R-M08-01")
    age = {
        "date_diff": {
            "from": {"user": "birth_date"},
            "to": {"notice": "notice_date"},
            "unit": "years",
        }
    }
    rule["condition"] = {"cmp": ">=", "left": {"const": 39, "unit": "years"}, "right": age}
    track = find_track(run_case(U4_01, sample), JEJU_TRACK)
    display = find_condition(track, "R-M08-01").display

    assert display.user_value == 28  # 1998-05-10생, 공고일 2026-10-02
    assert display.threshold.model_dump() == {"op": "<=", "value": 39, "unit": "years", "ref": None}


def test_display_single_comparison_field_and_in() -> None:
    """비교가 하나여도 대표 비교의 칸·집계를 싣는다(-284). 포함(in)은 값 목록이 기준값이다."""
    sample = jeju_sample()
    rule = next(r for r in sample["rule"] if r["rule_id"] == "R-M08-01")
    rule["condition"] = {"in": {"user": "is_married_or_engaged"}, "set": [False]}
    track = find_track(run_case(U4_01, sample), JEJU_TRACK)
    display = find_condition(track, "R-M08-01").display

    assert (display.field, display.agg, display.user_value) == (
        "is_married_or_engaged",
        None,
        False,
    )
    assert display.threshold.model_dump() == {
        "op": "in",
        "value": [False],
        "unit": None,
        "ref": None,
    }


def test_display_in_part() -> None:
    sample = jeju_sample()
    rule = next(r for r in sample["rule"] if r["rule_id"] == "R-M08-01")
    single = {"in": {"user": "is_married_or_engaged"}, "set": [False]}
    rule["condition"] = {"all": [rule["condition"], single]}
    track = find_track(run_case(U4_01, sample), JEJU_TRACK)
    display = find_condition(track, "R-M08-01").display

    assert display.field is None and display.threshold is None
    assert [(p.field, p.threshold.op, p.threshold.value) for p in display.parts][1] == (
        "is_married_or_engaged",
        "in",
        [False],
    )


def test_display_lookup_threshold_ref() -> None:
    """기준표에서 찾은 기준값은 표 id·축 값(판정에 쓴 값)·표 원문 이름을 단다(-284)."""
    sample = jeju_sample()
    table = next(t for t in sample["lookup_table"] if t["lookup_table_id"] == "LT-M08-income100")
    track = find_track(run_case(U4_08, catalog_sample(U4_08)), JEJU_TRACK)
    parts = find_condition(track, "R-M08-09").display.parts

    assert parts[0].threshold.ref.model_dump() == {
        "lookup_table_id": "LT-M08-income100",
        "axes": {"household_size": 3},  # 본인 + 부모 2명
        "source_label": table["source_label"],
    }
    assert parts[1].threshold.ref is None  # 상수 기준값


def test_condition_topic_code() -> None:
    """대상 항목 코드는 natural_key 마지막 조각, 규칙으로 못 만든 조항은 기타다(-284·-352)."""
    sample = jeju_sample()
    rule = next(r for r in sample["rule"] if r["rule_id"] == "R-M08-04")
    rule["natural_key"] = "UNSUPPORTED|C-b40127b8-0030"
    track = find_track(run_case(U4_01, sample), JEJU_TRACK)

    assert find_condition(track, "R-M08-01").topic_code == "HOUSING"
    assert find_condition(track, "R-M08-09").topic_code == "INCOME_ASSET"
    assert find_condition(track, "R-M08-04").topic_code == "OTHER_UNSUPPORTED"


def test_identification_display() -> None:
    """유형 구분 조건이 있으면 결과와 상관없이 재료를 싣는다(-284). NO_MATCH 카드는 이걸 쓴다.
    대학생·취업준비생은 카탈로그 예/아니오 칸 둘을 any로 묶는다(옛 `study_work_status in [...]`를
    -461에서 바꿔 쓴 샘플)."""
    response = run_case(load_json(CASE_DIR / "MT-01.json"))
    no_match = find_track(response, UNIVERSITY).identification
    display = no_match.display

    assert no_match.id_status == "NO_MATCH"
    assert display.subject_label == display.source_label != ""
    assert (display.target, display.field, display.threshold) == ("SELF", None, None)
    assert [(p.field, p.user_value, p.threshold.op, p.threshold.value) for p in display.parts] == [
        ("is_university_student", False, "==", True),
        ("is_job_seeker", False, "==", True),
    ]
    assert display.base_date == date(2026, 8, 28)  # 공고일
    assert find_track(response, YOUTH).identification.display.field == "birth_date"


def test_condition_carries_unknown_fields() -> None:
    """모름 칸은 조건 결과 `unknown_fields`로 나가고(-414 D4), 다시 묻지 않아 물을 칸에는 없다."""
    person = copy.deepcopy(U4_01["request"]["person"])
    person["facts"].pop("owns_house")
    person["unknown_fields"] = ["owns_house"]
    track = find_track(run_case(U4_01, person=person), JEJU_TRACK)

    unknown = [c for c in track.conditions if c.unknown_fields]
    assert unknown and all(c.unknown_fields == ["owns_house"] for c in unknown)
    assert all(c.result == "NEEDS_REVIEW" and "USER_UNKNOWN" in c.reasons for c in unknown)
    assert "owns_house" not in [a.field for a in track.fields_to_ask if a.kind == "FIELD"]


def test_identification_display_empty_without_type_condition() -> None:
    track = find_track(run_case(U4_01), JEJU_TRACK)
    assert track.identification.display is None


# ---- judged ---------------------------------------------------------------


def test_judged_collects_base_dates() -> None:
    sample = jeju_sample()
    rules = {r["rule_id"]: r for r in sample["rule"]}
    rules["R-M08-01"]["base_date"] = {"context": "apply_date"}
    rules["R-M08-02"]["base_date"] = {"const": "2026-09-01"}
    judged = run_case(U4_01, sample).judged

    assert judged.uses_apply_date is True
    assert [(b.kind, b.date) for b in judged.base_dates] == [
        ("APPLY_DATE", date(2026, 10, 20)),
        ("FIXED", date(2026, 9, 1)),
        ("NOTICE_DATE", date(2026, 10, 2)),
    ]


def test_condition_carries_topic_code_of_rule() -> None:
    case = load_json(CASE_PATHS[0])
    with_topic = build_case_input(case)
    for rule in with_topic["rule"]:
        rule["topic_code"] = "HOUSING"
    response = run_case(case, with_topic)
    conditions = [c for track in response.tracks for c in track.conditions]

    assert conditions
    assert {c.topic_code for c in conditions} == {"HOUSING"}


# ---- 직접 확인할 사항·공고 답(-392) ------------------------------------------


def test_check_guides_from_disqualification_rule_and_old_self_check() -> None:
    """경로의 직접 확인할 사항은 결격 칼럼 규칙(칼럼 키·이름)과 재추출 전 막는 자가 확인 규칙
    (칼럼 없음)이다. 둘 다 종합에서 빠져 경로 결과는 그대로다."""
    sample = jeju_sample()
    rule = next(r for r in sample["rule"] if r["rule_id"] == "R-M08-02")
    banned = copy.deepcopy(rule) | {
        "rule_id": "R-M08-95",
        "source_order": 95,
        "effect": {"kind": "CANNOT_APPLY"},
        "condition": {
            "cmp": "==",
            "left": {"user": "is_resident_registration_active"},
            "right": {"const": False},
        },
    }
    sample["rule"].append(banned)
    before = find_track(run_case(U4_01), JEJU_TRACK)
    track = find_track(run_case(U4_01, sample), JEJU_TRACK)

    assert [(g.rule_id, [c.key for c in g.columns]) for g in track.check_guides] == [
        ("R-M08-04", []),
        ("R-M08-95", ["is_resident_registration_active"]),
    ]
    assert track.check_guides[1].columns[0].name == "주민등록 말소·거주불명 여부"
    assert track.check_guides[1].evidence_clause_ids == rule["evidence_clause_ids"]
    condition = find_condition(track, "R-M08-95")
    assert (condition.result, condition.reasons, condition.counted) == (
        "NEEDS_REVIEW",
        ["DIRECT_CHECK"],
        False,
    )
    assert (track.result, track.best_scope_unit) == (before.result, before.best_scope_unit)
    assert all(a.field != "is_resident_registration_active" for a in track.fields_to_ask)


def test_notice_answers_override_person_for_this_notice() -> None:
    """공고 전용 답(D3)은 이 공고 판정에서만 사람 스냅샷 위에 덮는다. 같은 칸이면 공고 답이 앞서고,
    공고에서 모름이면 프로필 값을 뺀다. 세대원 답은 같은 member_id에 덮는다."""
    answers = {
        "facts": {"owns_house": True},
        "unknown_fields": ["subscription_payment_count"],
        "members": [{"member_id": "M1", "facts": {"owns_house": True}}],
    }
    request = DetailRequest.model_validate(U4_01["request"] | {"notice_answers": answers})
    person = apply_notice_answers(request).person
    assert person.facts["owns_house"] is True
    assert "subscription_payment_count" not in person.facts
    assert "subscription_payment_count" in person.unknown_fields
    assert next(m for m in person.members if m.member_id == "M1").facts["owns_house"] is True
    # 요청 자체는 바뀌지 않는다
    assert request.person.facts["owns_house"] is False

    track = find_track(run_case(U4_01, notice_answers=answers), JEJU_TRACK)
    assert track.result == "INELIGIBLE"


def test_notice_specific_rank_rule_is_asked_then_judged_with_notice_answer() -> None:
    """공고 전용 칼럼 규칙도 판정한다. 값이 비면 물을 칸(순위 규칙이면 목적 RANK)이고, 그 공고의
    답이 오면 그 값으로 판정한다."""
    sample = jeju_sample()
    rule = next(r for r in sample["rule"] if r["rule_id"] == "R-M08-06")
    rule["condition"] = {
        "cmp": "==",
        "left": {"user": "is_industrial_complex_worker"},
        "right": {"const": True},
    }

    asked = find_track(run_case(U4_01, sample), JEJU_TRACK)
    ask = next(a for a in asked.fields_to_ask if a.field == "is_industrial_complex_worker")
    assert (ask.purpose, ask.kind, ask.scope_unit.kind, ask.scope_unit.value) == (
        "RANK",
        "FIELD",
        "RANK",
        1,
    )
    assert find_condition(asked, "R-M08-06").result == "NEEDS_INPUT"

    answers = {"facts": {"is_industrial_complex_worker": True}}
    judged = find_track(run_case(U4_01, sample, notice_answers=answers), JEJU_TRACK)
    assert find_condition(judged, "R-M08-06").result == "MET"
    assert all(a.field != "is_industrial_complex_worker" for a in judged.fields_to_ask)


def test_batch_items_carry_their_own_notice_answers() -> None:
    """묶음 요청은 사람 스냅샷이 하나지만 공고 답은 공고(items[])마다 다르다(D3)."""
    batch = BatchRequest.model_validate(
        {
            "request_id": "B-1",
            "judge_date": U4_01["request"]["judge_date"],
            "person": U4_01["request"]["person"],
            "items": [
                {"notice_version_id": "NV-M08-1"},
                {
                    "notice_version_id": "NV-M08-1",
                    "notice_answers": {"facts": {"owns_house": True}},
                },
            ],
        }
    )
    extraction = ExtractionResult.model_validate(build_case_input(U4_01))
    results = [
        judge(NoticeBundle.create(extraction), create_detail_request(batch, item))
        for item in batch.items
    ]
    assert [r.notice.result for r in results] == ["ELIGIBLE", "INELIGIBLE"]

"""U4 판정 정답 JSON(S15P31A303-182)이 스키마·판정 API 계약을 따르고 앞뒤가 맞는지 검사한다.

판정 엔진이 아니다. 정답에 적힌 조건별 결과에서 순위 묶음 → 경로 → 공고 대표를 U4 결합 규칙
(ELG-03, 결정 5·12·13·61)과 183 R1(같은 순위 묶음의 순위 부여 규칙끼리 OR)로 다시 계산해
정답과 같은지 본다. 조건별 결과 자체가 맞는지는 판정 엔진 정답 테스트(238)가 본다.
"""

import copy
import json
import re
from pathlib import Path

import pytest

from oinkoink_ai.judgment import DetailRequest, DetailResponse
from oinkoink_ai.judgment.contract import REASON_SIDE
from oinkoink_ai.schema import ExtractionResult

TESTS_DIR = Path(__file__).parents[1]
CASE_DIR = TESTS_DIR / "fixtures" / "judgment_cases"
SAMPLE_DIR = TESTS_DIR / "fixtures" / "extraction_samples"
CASE_PATHS = sorted(CASE_DIR.glob("*.json"))
# U4 표 번호(변형은 R) 또는 여러 경로 정답(MT) 번호
CASE_NAME = re.compile(r"U4-\d{2}R?|MT-\d{2}")
# 경로·공고 대표를 고를 때의 순서(앞이 좋다). 같으면 높은 순위(작은 값)를 고른다
RESULT_ORDER = ["ELIGIBLE", "NEEDS_INPUT", "NEEDS_REVIEW", "INELIGIBLE"]
DECIDED = ("MET", "NOT_MET")
BLOCKING = ("CANNOT_APPLY", "VOID")


def load_json(path: Path) -> dict:
    return json.loads(path.read_text(encoding="utf-8"))


def build_case_input(case: dict) -> dict:
    """바탕 샘플에 patch를 입힌 판정 입력. 객체 종류마다 remove → replace → add 순서다."""
    sample = copy.deepcopy(load_json(SAMPLE_DIR / f"{case['base']}.json"))
    for kind, ops in case["patch"].items():
        key = f"{kind}_id"
        rows = [r for r in sample.get(kind, []) if r[key] not in ops.get("remove", [])]
        for new in ops.get("replace", []):
            idx = [r[key] for r in rows].index(new[key])
            rows[idx] = new
        added = {r[key] for r in ops.get("add", [])}
        assert not added & {r[key] for r in rows}, (kind, added)
        sample[kind] = rows + ops.get("add", [])
    return sample


def combine_and(values: list[str]) -> str:
    """묶음 안의 항목을 AND로 합친다(U4 결합 규칙). NOT_APPLICABLE은 빼고 본다."""
    if "NOT_MET" in values:
        return "INELIGIBLE"
    for result in ("NEEDS_INPUT", "NEEDS_REVIEW"):
        if result in values:
            return result
    return "ELIGIBLE"


def combine_or(values: list[str]) -> str:
    """순위 부여 규칙끼리 OR로 합친다(R1)."""
    for result in ("MET", "NEEDS_INPUT", "NEEDS_REVIEW"):
        if result in values:
            return result
    return "NOT_MET"


def list_group_items(
    conditions: list[dict], rules: dict, rank: int | None
) -> list[tuple[str, list[dict]]]:
    """(항목 값, 그 값을 낸 조건) 목록. 공통 조건 + 그 순위 묶음 조건이고, 순위 부여 규칙은 OR로
    합쳐 한 항목이 된다. rank가 None이면 공통 조건만 본다."""
    counted = [c for c in conditions if c["counted"] and c["result"] != "NOT_APPLICABLE"]
    own = [c for c in counted if c["scope_unit"] and c["scope_unit"]["value"] == rank]
    assign = [c for c in own if rules[c["rule_id"]]["effect"]["kind"] == "ASSIGN_RANK"]
    common = [c for c in counted if c["scope_unit"] is None]
    items = [(c["result"], [c]) for c in common + own if c not in assign]
    if assign:
        value = combine_or([c["result"] for c in assign])
        items.append((value, [c for c in assign if c["result"] == value]))
    return items


def build_group_result(items: list[tuple[str, list[dict]]]) -> tuple[str, str | None]:
    """묶음 결과와 대표 사유. 대표 사유는 그 결과를 낸 조건들 중 사용자 쪽 > 공고 원문 쪽 > 시스템
    쪽, 같으면 앞 조건의 것이다."""
    result = combine_and([v for v, _ in items])
    if result not in ("NEEDS_INPUT", "NEEDS_REVIEW"):
        return result, None
    reasons = [c["main_reason"] for v, cs in items if v == result for c in cs]
    return result, min(reasons, key=lambda r: REASON_SIDE[r])


def list_ranks(track: dict) -> list[int]:
    return sorted({c["scope_unit"]["value"] for c in track["conditions"] if c["scope_unit"]})


def pick_best(results: list[tuple[str, object]]) -> tuple[str, object]:
    """(결과, 키) 중 가장 좋은 것. 같으면 앞의 것(높은 순위·앞 경로)."""
    return min(results, key=lambda x: RESULT_ORDER.index(x[0]))


@pytest.fixture(params=CASE_PATHS, ids=[p.stem for p in CASE_PATHS])
def case(request: pytest.FixtureRequest) -> dict:
    return load_json(request.param)


def test_cases_exist() -> None:
    """1차 정답이 빠지지 않았고 모든 파일이 이름 규칙을 따른다. 파일을 더해도 고치지 않는다(238)."""
    u4 = ["U4-01", "U4-02", "U4-03", "U4-06", "U4-06R", "U4-07", "U4-08", "U4-21", "U4-23", "U4-24"]
    # MT: 여러 경로 정답(-272, 행복주택 샘플)
    names = {p.stem for p in CASE_PATHS}
    assert {*u4, "MT-01", "MT-02"} <= names
    assert [n for n in sorted(names) if not CASE_NAME.fullmatch(n)] == []


def test_case_file_name_matches_id(case: dict) -> None:
    assert (CASE_DIR / f"{case['case_id']}.json").exists()


def test_case_input_passes_schema_model(case: dict) -> None:
    ExtractionResult.model_validate(build_case_input(case))


def test_case_passes_contract(case: dict) -> None:
    DetailRequest.model_validate(case["request"])
    response = DetailResponse.model_validate(case["expected"])

    assert response.status == "JUDGED"


def test_case_references_resolve(case: dict) -> None:
    sample = build_case_input(case)
    nv = sample["notice_version"][0]
    request, expected = case["request"], case["expected"]
    clauses = {c["clause_id"] for c in sample["clause"]}
    rules = {r["rule_id"] for r in sample["rule"]}
    tracks = {t["apply_track_id"] for t in sample["apply_track"]}
    units = {u["recruit_unit_id"] for u in sample.get("recruit_unit", [])}
    members = {m["member_id"] for m in request["person"].get("members", [])}

    judged = expected["judged"]
    assert request["notice_version_id"] == judged["notice_version_id"] == nv["notice_version_id"]
    assert judged["schema_version"] == nv["schema_version"]
    assert judged["rule_revision"] == nv["rule_revision"]
    assert judged["judge_date"] == request["judge_date"]
    assert judged["profile_version"] == request["person"]["profile_version"]
    assert {"kind": "NOTICE_DATE", "date": nv["notice_date"]} in judged["base_dates"]
    assert expected["notice"]["best_apply_track_id"] in tracks
    for t in expected["tracks"]:
        assert t["apply_track_id"] in tracks
        assert set(t["identification"]["evidence_clause_ids"]) <= clauses
        assert set(t["decisive_rule_ids"]) <= rules
        assert {u["recruit_unit_id"] for u in t["units"]} <= units
        for c in t["conditions"]:
            assert c["rule_id"] in rules
            assert set(c["evidence_clause_ids"]) <= clauses, c["rule_id"]
        for a in t["fields_to_ask"]:
            assert set(a["for_rule_ids"]) <= rules
            assert a.get("member_id") is None or a["member_id"] in members, a
        if t.get("rank"):
            assert set(t["rank"].get("basis_rule_ids", [])) <= rules
            assert set(t["rank"].get("evidence_clause_ids", [])) <= clauses


def test_case_conditions_match_rules(case: dict) -> None:
    sample = build_case_input(case)
    rules = {r["rule_id"]: r for r in sample["rule"]}
    person = case["request"]["person"]
    member_facts = {m["member_id"]: m["facts"] for m in person.get("members", [])}
    for t in case["expected"]["tracks"]:
        # 경로의 필수 규칙이 모두 실리고, 가점(보조) 규칙은 조건에 넣지 않는다
        required = {
            rid
            for rid, r in rules.items()
            if r.get("apply_track_id") in (None, t["apply_track_id"]) and r["grade"] == "REQUIRED"
        }
        assert {c["rule_id"] for c in t["conditions"]} == required
        guide_ids = [g["rule_id"] for g in t.get("check_guides", [])]
        for c in t["conditions"]:
            rule = rules[c["rule_id"]]
            for key in ("scope_unit", "stage", "grade", "evidence_clause_ids", "conflict_group"):
                assert c[key] == rule.get(key), (c["rule_id"], key)
            # 재추출 전 막는 자가 확인 규칙은 직접 확인할 사항: 종합에서 빼고 check_guides에 싣는다
            # (-392 D1·D7). 이 샘플들에는 결격 칼럼 규칙이 없다
            direct = rule["method"] == "SELF_CHECK" and rule["effect"]["kind"] in BLOCKING
            assert c["counted"] == (rule["grade"] == "REQUIRED" and not direct), c["rule_id"]
            assert (c["rule_id"] in guide_ids) == direct, c["rule_id"]
            if direct:
                assert (c["result"], c["reasons"]) == ("NEEDS_REVIEW", ["DIRECT_CHECK"])
            if rule["validation_status"] == "UNRESOLVED":
                assert c["result"] == "NEEDS_REVIEW", c["rule_id"]
                assert set(rule["failure_reasons"]) <= set(c["reasons"]), c["rule_id"]
            if c["result"] in DECIDED:
                assert not c["reasons"] and not c["missing_fields"], c["rule_id"]
                # 자가 확인 답은 없어졌다(-392). 자가 확인 규칙은 판정되지 않는다
                assert rule["method"] != "SELF_CHECK", c["rule_id"]
            # 입력 기준 태그는 공적 자료로 확인할 사실을 사용자 입력으로 판정했을 때만(-270 Q3)
            input_based = (
                c["result"] in DECIDED
                and rule["method"] == "ENGINE"
                and rule["fact_source"] == "PUBLIC_RECORD"
            )
            assert ("INPUT_BASED" in c["tags"]) == input_based, c["rule_id"]
            if c["result"] == "NEEDS_INPUT":
                assert c["missing_fields"], c["rule_id"]
            # 빠진 칸은 요청에 정말 없다
            for field in c["missing_fields"]:
                member_id, _, name = field.rpartition(".")
                facts = member_facts[member_id] if member_id else person["facts"]
                assert name not in facts, (c["rule_id"], field)


def test_case_conflict_tags(case: dict) -> None:
    for t in case["expected"]["tracks"]:
        groups: dict[str, list[dict]] = {}
        for c in t["conditions"]:
            if c["conflict_group"]:
                groups.setdefault(c["conflict_group"], []).append(c)
        for group, conds in groups.items():
            same = len({c["result"] for c in conds}) == 1
            for c in conds:
                assert ("CONFLICT_SAME_RESULT" in c["tags"]) == same, (group, c["rule_id"])


def test_case_combination_is_consistent(case: dict) -> None:
    rules = {r["rule_id"]: r for r in build_case_input(case)["rule"]}
    expected = case["expected"]
    track_results = []
    for t in expected["tracks"]:
        ranks = list_ranks(t)
        if not any(c["counted"] for c in t["conditions"]):
            # 규칙이 추출되지 않은 경로는 검증된 규칙이 없어 확인 필요(-272 열린 질문 4)
            assert (t["result"], t["main_reason"], t["scope_units"]) == (
                "NEEDS_REVIEW",
                "NO_EVIDENCE",
                [],
            )
            result, best_unit, main = "NEEDS_REVIEW", None, "NO_EVIDENCE"
        elif ranks:
            groups = [
                (n, *build_group_result(list_group_items(t["conditions"], rules, n))) for n in ranks
            ]
            assert t["scope_units"] == [
                {"scope_unit": {"kind": "RANK", "value": n}, "result": r, "main_reason": m}
                for n, r, m in groups
            ]
            result, best = pick_best([(r, (n, m)) for n, r, m in groups])
            rank, main = best
            best_unit = None if result == "INELIGIBLE" else {"kind": "RANK", "value": rank}
        else:
            result, main = build_group_result(list_group_items(t["conditions"], rules, None))
            best_unit = None
            assert t["scope_units"] == []
        assert (t["result"], t["best_scope_unit"], t["main_reason"]) == (result, best_unit, main)
        # 이 샘플들에는 모집단위별 규칙이 없어 모집단위 결과 = 경로 결과
        assert all(u["result"] == t["result"] for u in t["units"])
        track_results.append((t["result"], t))

    # 공고 대표: 결과가 같으면 내 신청 경로 → 식별 MATCH 경로 → 공고 순서(-270 D23)
    my_track = case["request"].get("my_apply_track_id")
    ordered = sorted(
        track_results,
        key=lambda x: (
            x[1]["apply_track_id"] != my_track,
            x[1]["identification"]["id_status"] != "MATCH",
        ),
    )
    result, best_track = pick_best(ordered)
    # n/m은 내 신청 경로, 없으면 대표 경로의 모집단위 기준(-270 D20)
    counted_track = next(
        (t for _, t in track_results if t["apply_track_id"] == my_track), best_track
    )
    assert expected["notice"] == {
        "result": result,
        "eligible_count": sum(u["result"] == "ELIGIBLE" for u in counted_track["units"]),
        "total_count": len(counted_track["units"]),
        "best_apply_track_id": best_track["apply_track_id"],
    }


def test_case_fields_to_ask_are_consistent(case: dict) -> None:
    """확정 미충족 묶음과 NEEDS_REVIEW 조건의 칸은 묻지 않고, 나머지 NEEDS_INPUT 조건의 빠진 칸은
    모두 묻는다. OR 묶음에 MET이 있으면 나머지 순위 부여 규칙도 묻지 않는다(R1). 경로가 지원
    가능이면 그보다 낮은 순위 묶음도 묻지 않는다(-270 D15). 경로 식별 칸은 규칙이 없을 수 있어
    근거 규칙이 있는 칸만 본다."""
    rules = {r["rule_id"]: r for r in build_case_input(case)["rule"]}
    for t in case["expected"]["tracks"]:
        conds = {c["rule_id"]: c for c in t["conditions"]}
        required: set[str] = set()
        ranks = list_ranks(t)
        if t["result"] == "ELIGIBLE" and t["best_scope_unit"]:
            ranks = [n for n in ranks if n <= t["best_scope_unit"]["value"]]
        for n in ranks or [None]:
            items = list_group_items(t["conditions"], rules, n)
            if build_group_result(items)[0] != "INELIGIBLE":
                required |= {c["rule_id"] for v, cs in items if v == "NEEDS_INPUT" for c in cs}
        assert [a["order"] for a in t["fields_to_ask"]] == list(
            range(1, len(t["fields_to_ask"]) + 1)
        )
        # 가점 칸(④, -275)은 조건이 아니라 가점 규칙에서 나와 끝에 붙는다. test_points.py가 본다
        purposes = [a["purpose"] for a in t["fields_to_ask"]]
        assert purposes == sorted(purposes, key=lambda p: p == "POINTS")
        asks = [a for a in t["fields_to_ask"] if a["purpose"] != "POINTS"]
        assert {rid for a in asks for rid in a["for_rule_ids"]} == required

        ask_ranks = [a["scope_unit"]["value"] if a["scope_unit"] else 0 for a in asks]
        assert ask_ranks == sorted(ask_ranks), "높은 순위 묶음부터 묻는다"
        for a in asks:
            if a["purpose"] == "TRACK_ID":
                assert a["field"] in t["identification"]["missing_fields"], a
                if not a["for_rule_ids"]:
                    continue
            key = f"{a['member_id']}.{a['field']}" if a["kind"] == "MEMBER_FIELD" else a["field"]
            missing = {f for rid in a["for_rule_ids"] for f in conds[rid]["missing_fields"]}
            assert key in missing, a
            scopes = [conds[rid]["scope_unit"] for rid in a["for_rule_ids"]]
            if a["purpose"] == "TRACK_ID":
                scopes.append(None)
            top = None if None in scopes else min(s["value"] for s in scopes)
            assert (a["scope_unit"] or {}).get("value") == top, a
        asked = {
            (f"{a['member_id']}.{a['field']}" if a["kind"] == "MEMBER_FIELD" else a["field"], rid)
            for a in asks
            for rid in a["for_rule_ids"]
        }
        for rid in required:
            for field in conds[rid]["missing_fields"]:
                assert (field, rid) in asked, (rid, field)


def test_case_rank_is_consistent(case: dict) -> None:
    sample = build_case_input(case)
    rules = {r["rule_id"]: r for r in sample["rule"]}
    for t in case["expected"]["tracks"]:
        if not list_ranks(t):
            assert t.get("rank") is None
            continue
        rank = t["rank"]
        if t["result"] == "ELIGIBLE":
            n = t["best_scope_unit"]["value"]
            basis = [
                c["rule_id"]
                for c in t["conditions"]
                if c["scope_unit"] == t["best_scope_unit"]
                and rules[c["rule_id"]]["effect"]["kind"] == "ASSIGN_RANK"
                and c["result"] == "MET"
            ]
            evidence = {e for rid in basis for e in rules[rid]["evidence_clause_ids"]}
            assert (rank["state"], rank["value"]) == ("RANKED", n)
            assert rank["basis_rule_ids"] == basis
            assert set(rank["evidence_clause_ids"]) == evidence
        elif t["result"] == "INELIGIBLE":
            assert rank["state"] == "NONE"
        else:
            assert rank["state"] == "UNDETERMINED"

"""평가 실행기(171)를 222 제주 샘플과 U4 정답으로 검사한다(165 PoC S1·S2와 같은 모양).

U4 정답(182) 중 샘플을 그대로 쓰는 제주 7건을 평가셋 케이스 모양으로 옮기고, 본인 주택 소유
1건을 더해 8건으로 상품 하나를 만든다. 정답 규칙이면 합격, 3순위 소득 기준을 일부러 틀리면
잘못된 "지원 가능"으로 불합격이어야 한다.
"""

import copy
import json
from pathlib import Path
from types import SimpleNamespace
from typing import Any

import pytest

from oinkoink_ai.evaluation import MIN_CASES, decide_judgment_open, run_evaluation
from oinkoink_ai.evaluation.__main__ import main
from oinkoink_ai.evaluation.runner import resolve_case_answers, score_case
from oinkoink_ai.schema import ExtractionResult
from oinkoink_ai.schema.codes import JudgmentMethod

FIXTURES = Path(__file__).parents[1] / "fixtures"
PRODUCT = "LH|PURCHASE|청년매입임대"
U4_IDS = ["U4-01", "U4-02", "U4-03", "U4-06", "U4-06R", "U4-07", "U4-08"]
TRAPS = {"U4-03": "WRONG_ELIGIBLE", "U4-06": "WRONG_ELIGIBLE", "U4-07": "WRONG_ELIGIBLE"}


def _load(path: Path) -> dict:
    return json.loads(path.read_text(encoding="utf-8"))


def _to_eval_case(case_id: str, u4: dict, trap: str | None) -> dict[str, Any]:
    """U4 정답 → 평가셋 케이스(경로 결과·대표 순위·순위 묶음만 채점)."""
    request = u4["request"]
    tracks = []
    for track in u4["expected"]["tracks"]:
        ranks = {
            str(s["scope_unit"]["value"]): s["result"]
            for s in track["scope_units"]
            if s["scope_unit"]["kind"] == "RANK"
        }
        best = track["best_scope_unit"]
        tracks.append(
            {
                "applicant_type": "YOUTH",
                "supply_class": None,
                "result": track["result"],
                "best_rank": best["value"] if best and track["result"] != "INELIGIBLE" else None,
                "ranks": ranks or None,
                "expected_rank": None,
                "main_reason": None,
                "fields_to_ask": None,
            }
        )
    return {
        "case_id": case_id,
        "product_key": PRODUCT,
        "notice_version_id": request["notice_version_id"],
        "judge_date": request["judge_date"],
        "person": request["person"],
        "expected": {"notice": {"result": u4["expected"]["notice"]["result"]}, "tracks": tracks},
        "trap": trap,
    }


@pytest.fixture
def eval_dir(tmp_path: Path) -> Path:
    root = tmp_path / "eval"
    cases = [
        _to_eval_case(
            f"T-{u4_id}", _load(FIXTURES / "judgment_cases" / f"{u4_id}.json"), TRAPS.get(u4_id)
        )
        for u4_id in U4_IDS
    ]
    owner = copy.deepcopy(cases[0])  # U4-01 사람이 본인 주택을 가지면 지원 불가
    owner["case_id"] = "T-OWNER"
    owner["person"]["facts"]["owns_house_self"] = True
    owner["expected"] = {
        "notice": {"result": "INELIGIBLE"},
        "tracks": [
            owner["expected"]["tracks"][0]
            | {"result": "INELIGIBLE", "best_rank": None, "ranks": None}
        ],
    }
    owner["trap"] = "WRONG_ELIGIBLE"
    (root / "cases" / "jeju").mkdir(parents=True)
    for case in [*cases, owner]:
        (root / "cases" / "jeju" / f"{case['case_id']}.json").write_text(
            json.dumps(case, ensure_ascii=False), encoding="utf-8"
        )
    (root / "self_checks").mkdir()
    answers = {
        "R-M08-04": {
            "question": "외국인이 아니거나 재외국민 주민등록신고자입니까?",
            "answer": "YES",
        }
    }
    (root / "self_checks" / "NV-M08-1.json").write_text(
        json.dumps({"notice_version_id": "NV-M08-1", "answers": answers}, ensure_ascii=False),
        encoding="utf-8",
    )
    return root


def _write_extraction(tmp_path: Path, household_size: int = 1) -> Path:
    """222 제주 샘플. household_size를 바꾸면 3순위 소득 기준을 그 가구원 수 값으로 읽는다."""
    sample = _load(FIXTURES / "extraction_samples" / "jeju-youth-purchase.json")
    rank3 = next(r for r in sample["rule"] if r["rule_id"] == "R-M08-10")
    rank3["condition"]["all"][0]["right"]["key"]["household_size"]["const"] = household_size
    folder = tmp_path / f"ext-{household_size}" / "jeju"
    folder.mkdir(parents=True)
    (folder / "extraction-result.json").write_text(
        json.dumps(sample, ensure_ascii=False), encoding="utf-8"
    )
    return folder.parent


def test_correct_rules_pass(tmp_path: Path, eval_dir: Path) -> None:
    report = run_evaluation(_write_extraction(tmp_path), eval_dir)
    product = report["products"][PRODUCT]
    assert (product["passed"], product["reasons"]) == (True, [])
    assert product["stats"]["track_exact"] == product["stats"]["tracks"] == 8
    assert product["notice_version_ids"] == ["NV-M08-1"]
    assert report["notices"]["NV-M08-1"]["rule_count"] == 18


def test_wrong_eligible_fails(tmp_path: Path, eval_dir: Path) -> None:
    """3순위 본인 소득을 3인 기준으로 읽으면 U4-07이 잘못된 "지원 가능"이 된다(165 S2)."""
    report = run_evaluation(_write_extraction(tmp_path, household_size=3), eval_dir)
    product = report["products"][PRODUCT]
    assert not product["passed"]
    stats = product["stats"]
    assert stats["wrong_eligible_track"] >= 1 and stats["wrong_eligible_rank"] >= 1
    assert any(reason.startswith("잘못된 '지원 가능'") for reason in product["reasons"])
    wrong = {
        r["case_id"]
        for r in report["cases"]
        if any(t.get("wrong_eligible_track") for t in r["tracks"])
    }
    assert "T-U4-07" in wrong


def test_missing_extraction_is_failure(tmp_path: Path, eval_dir: Path) -> None:
    empty = tmp_path / "empty"
    empty.mkdir()
    product = run_evaluation(empty, eval_dir)["products"][PRODUCT]
    assert not product["passed"]
    assert f"처리 실패 {MIN_CASES}건" in product["reasons"]


def test_product_filter(tmp_path: Path, eval_dir: Path) -> None:
    report = run_evaluation(_write_extraction(tmp_path), eval_dir, product_key="SH|HAPPY|행복주택")
    assert report["products"] == {} and report["cases"] == []


def _counts(**changes: int) -> dict[str, int]:
    zero = (
        "failed",
        "track_unmatched",
        *(f"wrong_eligible_{u}" for u in ("notice", "track", "rank")),
    )
    base = {"cases": 8, "cases_eligible": 2, "cases_trap": 2, "tracks": 8, "track_exact": 8}
    return dict.fromkeys(zero, 0) | base | changes


def test_decide_judgment_open_reasons() -> None:
    assert decide_judgment_open(_counts()).passed
    decision = decide_judgment_open(
        _counts(cases=7, cases_eligible=0, cases_trap=0, tracks=7, track_exact=6)
    )
    assert not decision.passed
    assert decision.reasons == (
        "케이스 7건(최소 8건)",
        "지원 가능 정답 케이스 없음",
        "함정 케이스 없음",
        "경로 일치 6/7",
    )
    assert decide_judgment_open(_counts(wrong_eligible_rank=1)).reasons == (
        "잘못된 '지원 가능' 공고·경로·순위 묶음 0·0·1건",
    )


def test_main_writes_report(
    tmp_path: Path, eval_dir: Path, capsys: pytest.CaptureFixture[str]
) -> None:
    out = tmp_path / "report.json"
    args = [
        "--extraction-dir",
        str(_write_extraction(tmp_path)),
        "--out",
        str(out),
        "--eval-dir",
        str(eval_dir),
    ]
    assert main(args) == 0
    report = _load(out)
    assert report["products"][PRODUCT]["passed"]
    assert report["run_id"].startswith("eval-")
    assert f"합격 {PRODUCT}" in capsys.readouterr().out


def _self_check(rule_id: str, topic: str | None, question: str, key: str = "A|B|APPLY|X") -> Any:
    return SimpleNamespace(
        rule_id=rule_id,
        method=JudgmentMethod.SELF_CHECK,
        topic_code=topic,
        natural_key=key,
        self_check_question=question,
    )


def _resolve(answers: dict[str, str], *rules: Any) -> dict[str, str]:
    case = {"case_id": "C-1", "self_check_answers": answers}
    return resolve_case_answers(case, SimpleNamespace(rule=list(rules)))


def test_case_answer_applies_to_rules_of_topic() -> None:
    rules = [_self_check("R-1", "OTHER_A", "질문"), _self_check("R-2", "OTHER_B", "다른 질문")]

    assert _resolve({"OTHER_A": "NO"}, *rules) == {"R-1": "NO"}


def test_case_answer_covers_copies_with_same_question() -> None:
    rules = [_self_check("R-1", "OTHER_A", "질문"), _self_check("R-2", "OTHER_A", " 질문 ")]

    assert _resolve({"OTHER_A": "YES"}, *rules) == {"R-1": "YES", "R-2": "YES"}


def test_case_answer_reads_topic_from_old_natural_key() -> None:
    rule = _self_check("R-1", None, "질문", key="A|B|APPLY|OTHER_A")

    assert _resolve({"OTHER_A": "YES"}, rule) == {"R-1": "YES"}


def test_case_answer_with_different_questions_is_error() -> None:
    rules = [_self_check("R-1", "OTHER_A", "질문"), _self_check("R-2", "OTHER_A", "다른 질문")]

    with pytest.raises(ValueError, match="C-1 topic OTHER_A: 질문 문장이 다른"):
        _resolve({"OTHER_A": "YES"}, *rules)


def test_case_answer_without_rule_is_error() -> None:
    with pytest.raises(ValueError, match="C-1 topic OTHER_A: 맞는 자가 확인 규칙이 없다"):
        _resolve({"OTHER_A": "YES"}, _self_check("R-1", "OTHER_B", "질문"))


def test_case_without_answers_resolves_nothing() -> None:
    assert resolve_case_answers({"case_id": "C-1"}, SimpleNamespace(rule=[])) == {}


def test_case_answer_error_stops_scoring() -> None:
    """처리 실패로 세지 않고 멈춘다(363)."""
    extraction = ExtractionResult.model_validate(
        _load(FIXTURES / "extraction_samples" / "jeju-youth-purchase.json")
    )
    case = {"case_id": "C-1", "self_check_answers": {"OTHER_NOPE": "YES"}}

    with pytest.raises(ValueError, match="맞는 자가 확인 규칙이 없다"):
        score_case(case, extraction, {})

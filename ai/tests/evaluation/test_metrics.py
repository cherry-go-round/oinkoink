"""평가 지표 집계(543)를 작은 가짜 평가 보고서·처리 기록으로 검사한다."""

import json
from pathlib import Path
from typing import Any

import pytest

from oinkoink_ai.evaluation.metrics import (
    build_cost_metrics,
    build_judgment_metrics,
    build_markdown,
    build_notice_cost,
    list_reports,
    main,
)


def _call(attempt: int, input_tokens: int, credits: int, seconds: float) -> dict[str, Any]:
    return {
        "attempt": attempt,
        "input_tokens": input_tokens,
        "output_tokens": input_tokens // 10,
        "est_credits": credits,
        "seconds": seconds,
    }


def _direct_report() -> dict[str, Any]:
    """직접 호출 기록: 규칙 묶음(재시도 1회)·서류 묶음·재생만 한 데이터 묶음·호출 없는 묶음."""
    return {
        "notice_version_id": "NV-A-1",
        "processing_status": "COMPLETE",
        "documents": [{"pages": 8}, {"pages": 2}, {"failure": "PARSE_FAILED"}],
        "bundles": [
            {
                "bundle_id": "B01",
                "attempts": 2,
                "failures": [],
                "calls": [_call(1, 1000, 600, 10.0), _call(2, 500, 100, 5.0)],
            },
            {
                "bundle_id": "D1",
                "kind": "DOC",
                "attempts": 1,
                "failures": [],
                "calls": [_call(1, 800, 300, 4.0)],
            },
            {
                "bundle_id": "B02",
                "kind": "DATA",
                "attempts": 1,
                "failures": [],
                "calls": [_call(1, 0, 0, 0.0)],
            },
            {"bundle_id": "B03", "attempts": 0, "failures": [], "calls": []},
        ],
    }


def _round(round_no: int, batch_id: str, requested: int, credits: int, seconds: float) -> dict:
    return {
        "round_no": round_no,
        "batch_id": batch_id,
        "requested": requested,
        "recorded": requested,
        "failed": 0,
        "seconds": seconds,
        "input_tokens": 100 * requested,
        "output_tokens": 50 * requested,
        "cache_creation_input_tokens": 10,
        "cache_read_input_tokens": 1000,
        "est_credits": credits,
    }


def _batch_report(version_id: str, rounds: list[dict]) -> dict[str, Any]:
    """배치 기록: 묶음 호출은 모두 재생(토큰 0)이고 사용량은 회차에 있다."""
    return {
        "notice_version_id": version_id,
        "processing_status": "PARTIALLY_UNRESOLVED",
        "documents": [{"pages": 20}],
        "bundles": [
            {"bundle_id": "B01", "attempts": 1, "failures": [], "calls": [_call(1, 0, 0, 0.0)]},
            {
                "bundle_id": "B02",
                "kind": "DATA",
                "attempts": 2,
                "failures": ["x"],
                "calls": [_call(1, 0, 0, 0.0), _call(2, 0, 0, 0.0)],
            },
        ],
        "batch": {"rounds": rounds, "est_credits": sum(r["est_credits"] for r in rounds)},
    }


def _track(label: str, **values: Any) -> dict[str, Any]:
    return {"label": label, "matched": True, "result": True, "exact": True, **values}


def _eval_report() -> dict[str, Any]:
    stats = {
        "cases": 4,
        "failed": 0,
        "notice_match": 2,
        "tracks": 5,
        "track_exact": 1,
        "track_unmatched": 1,
        "ranks_scored": 2,
        "ranks_match": 1,
        "wrong_eligible_notice": 0,
        "wrong_eligible_track": 0,
        "wrong_eligible_rank": 0,
    }
    miss = {"result": False, "exact": False}
    return {
        "run_id": "eval-x",
        "engine_version": "9.9.9",
        "git_commit": "abc1234",
        "products": {"LH|TEST|상품": {"stats": stats}},
        "cases": [
            {"case_id": "T-01", "diffs": [], "tracks": [_track("YOUTH/*")]},
            {
                "case_id": "T-02",
                "diffs": [],
                "tracks": [
                    _track(
                        "YOUTH/*", **miss, expected_result="ELIGIBLE", actual_result="NEEDS_REVIEW"
                    ),
                    _track(
                        "STUDENT/*", **miss, expected_result="ELIGIBLE", actual_result="INELIGIBLE"
                    ),
                ],
            },
            # 옛 보고서: 경로에 expected_result가 없어 diffs 글에서 읽는다
            {
                "case_id": "T-03",
                "diffs": ["YOUTH/* result: ELIGIBLE ≠ NEEDS_INPUT", "YOUTH/* ranks: {} ≠ {}"],
                "tracks": [_track("YOUTH/*", **miss), {"label": "OTHER/*", "matched": False}],
            },
            {"case_id": "T-04", "diffs": [], "tracks": [_track("YOUTH/*", exact=False)]},
            {"case_id": "T-05", "diffs": [], "failed": "추출 결과 없음"},
        ],
    }


def test_build_judgment_metrics_counts_mismatch_kinds() -> None:
    judgment = build_judgment_metrics(_eval_report())

    assert judgment["total"]["track_exact"] == 1
    assert judgment["total"]["tracks"] == 5
    assert judgment["total"]["wrong_ineligible_track"] == 1
    assert judgment["mismatch_kinds"] == {
        "확인 필요": 1,
        "입력 필요": 1,
        "순위 다름": 1,
        "잘못된 지원 불가": 1,
        "맞는 경로 없음": 1,
    }
    kinds = {(m["case_id"], m["label"]): m["kind"] for m in judgment["mismatches"]}
    assert kinds[("T-03", "YOUTH/*")] == "입력 필요"
    assert kinds[("T-04", "YOUTH/*")] == "순위 다름"


def test_build_notice_cost_direct_skips_replayed_calls() -> None:
    cost = build_notice_cost(_direct_report())

    assert (cost.pages, cost.calls, cost.replayed_calls) == (10, 3, 1)
    assert (cost.credits, cost.retry_credits) == (1000, 100)
    assert cost.kind_credits == {"RULE": 700, "DOC": 300}
    assert cost.seconds == 19.0
    assert (cost.first_pass_bundles, cost.bundles) == (2, 3)
    assert not cost.is_batch


def test_build_cost_metrics_batch_uses_rounds_and_counts_shared_wait_once() -> None:
    first = _batch_report("NV-B-1", [_round(1, "mb1", 5, 400, 300.0), _round(2, "mb2", 1, 50, 200)])
    second = _batch_report("NV-B-2", [_round(1, "mb1", 3, 150, 300.0)])

    cost = build_cost_metrics([first, second])

    notice = cost["notices"][0]
    assert notice["is_batch"] and notice["rounds"] == 2
    assert (notice["calls"], notice["credits"], notice["retry_credits"]) == (6, 450, 50)
    assert notice["seconds"] == 500.0
    total = cost["total"]
    assert (total["credits"], total["usd"], total["credits_per_notice"]) == (600, 0.06, 300.0)
    assert total["credits_per_page"] == 15.0
    assert (total["batch_rounds"], total["batch_wait_seconds"]) == (2, 500.0)
    assert total["cache_read_tokens"] == 3000
    assert cost["kind_credits"] == {}


def test_build_markdown_has_tables() -> None:
    direct = build_markdown(
        "11/08", build_judgment_metrics(_eval_report()), build_cost_metrics([_direct_report()])
    )
    batch = build_markdown(
        "", None, build_cost_metrics([_batch_report("NV-B-1", [_round(1, "mb1", 5, 400, 300.0)])])
    )

    assert "## 지표 11/08" in direct
    assert "| **합계** | 4 | 1/5 | 1/2 | 2/4 | 0·0·0 | 1 | 0 |" in direct
    assert "LH\\|TEST\\|상품" in direct
    assert "규칙 70.0%, 서류 30.0%, 데이터 0.0%, 선정방식 0.0%" in direct
    assert "재시도 크레딧: 100(10.0%)" in direct
    assert "| NV-B-1 | 배치 1회차 | 20 | 5 |" in batch
    assert "묶음 종류별 비중: 해당 없음" in batch


def test_main_reads_files_and_writes_json(tmp_path: Path) -> None:
    eval_path = tmp_path / "eval.json"
    eval_path.write_text(json.dumps(_eval_report(), ensure_ascii=False), encoding="utf-8")
    for report in (_direct_report(), _batch_report("NV-B-1", [_round(1, "mb1", 5, 400, 300.0)])):
        folder = tmp_path / "runs" / report["notice_version_id"]
        folder.mkdir(parents=True)
        (folder / "report.json").write_text(json.dumps(report), encoding="utf-8")
    out = tmp_path / "out" / "metrics.json"

    assert [r["notice_version_id"] for r in list_reports([tmp_path])] == ["NV-A-1", "NV-B-1"]
    code = main(
        ["--eval", str(eval_path), "--reports", str(tmp_path / "runs"), "--json", "--out", str(out)]
    )

    assert code == 0
    payload = json.loads(out.read_text(encoding="utf-8"))
    assert payload["judgment"]["run_id"] == "eval-x"
    assert payload["cost"]["total"]["notices"] == 2


def test_main_requires_an_input() -> None:
    with pytest.raises(SystemExit):
        main([])

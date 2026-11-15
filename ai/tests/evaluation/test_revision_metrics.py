"""발표 지표(817): TP·TN·FP·FN 집계와 차수 이력."""

from datetime import UTC, datetime
from pathlib import Path
from typing import Any

import pytest

from oinkoink_ai.evaluation.revision_metrics import (
    build_confusion,
    build_extraction_table,
    build_judgment_table,
    count_judgments,
    list_case_agencies,
    list_revision_history,
    summarize_history,
)


def _track(expected: str, actual: str | None, *, matched: bool = True) -> dict[str, Any]:
    if not matched:
        return {"label": "YOUTH/*", "matched": False}
    return {
        "label": "YOUTH/*",
        "matched": True,
        "expected_result": expected,
        "actual_result": actual,
    }


def test_confusion_metrics_and_empty_denominators() -> None:
    metrics = build_confusion({"TP": 8, "FP": 1, "FN": 2, "TN": 9, "ABSTAIN": 5})

    assert metrics["precision"] == round(8 / 9, 4)
    assert metrics["recall"] == 0.8
    assert metrics["f1"] == round(2 * (8 / 9) * 0.8 / ((8 / 9) + 0.8), 4)
    assert metrics["accuracy"] == 0.85
    assert metrics["fp_rate"] == 0.1
    assert metrics["abstain_rate"] == 0.2
    assert build_confusion({})["precision"] is None


def test_judgment_tracks_are_split_by_agency_and_abstain_is_separate() -> None:
    report = {
        "cases": [
            {
                "case_id": "SHH-01",
                "tracks": [_track("ELIGIBLE", "ELIGIBLE"), _track("INELIGIBLE", "ELIGIBLE")],
            },
            {
                "case_id": "GHH-01",
                "tracks": [_track("ELIGIBLE", "NEEDS_REVIEW"), _track("INELIGIBLE", "INELIGIBLE")],
            },
            {
                "case_id": "GHH-02",
                "tracks": [_track("NEEDS_INPUT", "NEEDS_INPUT"), _track("x", None, matched=False)],
            },
            {"case_id": "LHP-01", "failed": "추출 결과 없음"},
        ]
    }
    agencies = {"SHH-01": "SH", "GHH-01": "GH", "GHH-02": "GH", "LHP-01": "LH"}

    counts = count_judgments(report, agencies)

    assert counts["SH"] == {"TP": 1, "FP": 1}
    assert counts["GH"] == {"ABSTAIN": 1, "TN": 1, "EXPECTED_ABSTAIN": 1, "MISSING": 1}
    assert counts["LH"] == {"FAILED": 1}
    assert counts["ALL"]["TP"] == 1 and counts["ALL"]["FAILED"] == 1


def test_judgment_table_compares_first_and_current() -> None:
    first = {"cases": [{"case_id": "SHH-01", "tracks": [_track("ELIGIBLE", "NEEDS_REVIEW")]}]}
    current = {"cases": [{"case_id": "SHH-01", "tracks": [_track("ELIGIBLE", "ELIGIBLE")]}]}

    table = build_judgment_table(first, current, {"SHH-01": "SH"})

    assert table["SH"]["first"]["abstain"] == 1 and table["SH"]["first"]["recall"] is None
    assert table["SH"]["current"]["tp"] == 1 and table["SH"]["current"]["recall"] == 1.0


def test_extraction_records_count_value_error_as_fp_and_fn() -> None:
    records = [
        {
            "agency": "LH",
            "area": "보증금",
            "verdict": {"first": "VALUE_ERROR", "current": "TP", "screen": "TP"},
        },
        {
            "agency": "LH",
            "area": "보증금",
            "verdict": {"first": "TP", "current": "TP", "screen": "FN"},
        },
        {
            "agency": "SH",
            "area": "가점",
            "verdict": {"first": "TN", "current": "TN", "screen": None},
        },
    ]

    table = build_extraction_table(records)

    first = table["보증금"]["first"]
    assert (first["tp"], first["fp"], first["fn"], first["value_error"]) == (1, 1, 1, 1)
    assert table["LH/보증금"]["screen"]["recall"] == 0.5
    assert table["가점"]["first"]["accuracy"] == 1.0
    assert "screen" not in table["가점"]
    assert table["ALL"]["current"]["tp"] == 2


def test_unknown_verdict_is_rejected() -> None:
    with pytest.raises(ValueError, match="모르는 판정"):
        build_extraction_table([{"agency": "LH", "area": "주소", "verdict": {"first": "OK"}}])


class _Store:
    def __init__(self, keys: set[str]) -> None:
        self.keys = keys

    def has_object(self, key: str) -> bool:
        return key in self.keys


class _Cursor:
    def __init__(self, rows: list[dict[str, Any]]) -> None:
        self.rows = rows

    def __enter__(self) -> "_Cursor":
        return self

    def __exit__(self, *args: object) -> None:
        return None

    def execute(self, sql: str) -> None:
        return None

    def fetchall(self) -> list[dict[str, Any]]:
        return self.rows


class _Conn:
    def __init__(self, rows: list[dict[str, Any]]) -> None:
        self.rows = rows

    def cursor(self) -> _Cursor:
        return _Cursor(self.rows)


def test_history_splits_rerun_and_tool_revisions() -> None:
    at = datetime(2026, 11, 13, tzinfo=UTC)
    rows = [
        {"vid": "NV-LH-1-1", "agency": "LH", "current_revision": 2, "rule_revision": r,
         "published_at": at, "extracted_at": at}
        for r in (0, 1, 2)
    ] + [
        {"vid": "NV-SH-9-1", "agency": "SH", "current_revision": 0, "rule_revision": 0,
         "published_at": at, "extracted_at": at}
    ]  # fmt: skip
    store = _Store({"runs/NV-LH-1-1/0/report.json", "runs/NV-LH-1-1/1/report.json"})

    history = list_revision_history(_Conn(rows), store)
    summary = summarize_history(history)

    assert [r["has_report"] for r in history[0]["revisions"]] == [True, True, False]
    assert summary["LH"] == {
        "notices": 1,
        "unchanged": 0,
        "revisions_after_first": 2,
        "rerun_revisions": 1,
        "tool_revisions": 1,
    }
    assert summary["ALL"]["notices"] == 2 and summary["ALL"]["unchanged"] == 1


def test_case_agencies_come_from_product_key() -> None:
    agencies = list_case_agencies(Path(__file__).parents[2] / "eval")

    assert agencies and set(agencies.values()) <= {"LH", "SH", "GH"}
    assert {"LH", "SH", "GH"} <= set(agencies.values())

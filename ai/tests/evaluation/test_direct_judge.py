"""범용 LLM 직접 판정 비교(546). 가짜 응답으로 표본·지시문·채점·상한·기록 재사용을 본다."""

import json
from pathlib import Path
from typing import Any

import pytest

from oinkoink_ai.evaluation import direct_judge
from oinkoink_ai.evaluation.direct_judge import (
    ModelRate,
    build_messages,
    build_response_schema,
    estimate_credits,
    run_direct_judge,
    score_direct_case,
    select_cases,
)


def _track(applicant_type: str, result: str, **overrides: Any) -> dict[str, Any]:
    track = {
        "applicant_type": applicant_type,
        "supply_class": None,
        "result": result,
        "best_rank": 1 if result != "INELIGIBLE" else None,
        "ranks": {"1": result, "2": "INELIGIBLE"},
        "expected_rank": 1 if result == "ELIGIBLE" else None,
        "main_reason": None,
        "fields_to_ask": [],
    }
    track.update(overrides)
    return track


def _case(
    case_id: str,
    product: str,
    notice: str,
    tracks: list[dict[str, Any]],
    trap: str | None = None,
) -> dict[str, Any]:
    order = {"ELIGIBLE": 0, "NEEDS_INPUT": 1, "NEEDS_REVIEW": 2, "INELIGIBLE": 3}
    best = min((t["result"] for t in tracks), key=order.__getitem__)
    return {
        "case_id": case_id,
        "title": f"{case_id} 사례",
        "product_key": product,
        "notice_version_id": notice,
        "judge_date": "2026-11-10",
        "person": {
            "profile_version": 1,
            "facts": {"birth_date": "2000-01-01", "applicant_monthly_income": 1_000_000},
            "unknown_fields": [],
            "members": [{"member_id": "M1", "relation": "PARENT", "facts": {}}],
            "history": {"state": "NONE"},
        },
        "expected": {"notice": {"result": best}, "tracks": tracks},
        "trap": trap,
    }


def _answer(case: dict[str, Any], **changes: Any) -> dict[str, Any]:
    """정답을 그대로 옮긴 LLM 응답. `changes`는 첫 경로에 덮어쓴다."""
    tracks = []
    for index, exp in enumerate(case["expected"]["tracks"]):
        ranks = exp["ranks"] or {}
        track = {
            "track_key": direct_judge.build_track_key(exp),
            "result": exp["result"],
            "best_rank": exp["best_rank"],
            "rank_groups": [{"rank": int(k), "result": v} for k, v in ranks.items()],
            "expected_rank": exp["expected_rank"],
            "main_reason": exp["main_reason"],
            "fields_to_ask": [
                {"who": "SELF" if "." not in f else "M1", "field": f.split(".")[-1]}
                for f in exp["fields_to_ask"] or []
            ],
            "evidence_pages": [3],
            "why": "근거",
        }
        if index == 0:
            track.update(changes)
        tracks.append(track)
    return {"tracks": tracks, "summary": "요약"}


CASES = [
    _case("A-01", "LH|A", "NV-A-1", [_track("YOUTH", "ELIGIBLE")]),
    _case("A-02", "LH|A", "NV-A-1", [_track("YOUTH", "INELIGIBLE")], trap="WRONG_ELIGIBLE"),
    _case("A-03", "LH|A", "NV-A-1", [_track("YOUTH", "ELIGIBLE")], trap="SUM_ASSET"),
    _case("A-04", "LH|A", "NV-A-2", [_track("YOUTH", "ELIGIBLE")]),
    _case("B-01", "SH|B", "NV-B-1", [_track("STUDENT", "INELIGIBLE")], trap="WRONG_ELIGIBLE"),
    _case(
        "B-02",
        "SH|B",
        "NV-B-1",
        [
            _track("STUDENT", "NEEDS_INPUT", fields_to_ask=["PARENT.monthly_income"]),
            _track("YOUTH", "ELIGIBLE", supply_class="GENERAL"),
        ],
    ),
]


def test_select_cases_takes_one_trap_and_one_eligible_from_first_notice() -> None:
    picked = select_cases(CASES, per_product=2)

    assert [c["case_id"] for c in picked] == ["A-02", "A-01", "B-01", "B-02"]
    assert [c["case_id"] for c in select_cases(CASES, case_ids=["B-02", "A-04"])] == [
        "A-04",
        "B-02",
    ]


def test_build_messages_lists_tracks_person_and_notice_text() -> None:
    columns = {"birth_date": "생년월일"}
    system, user = build_messages(CASES[5], "[C-1 · 3쪽] 신청자격", columns=columns)

    assert "ELIGIBLE" in system and "생년월일" in system
    assert "판정하는 날: 2026-11-10" in user
    assert "STUDENT/*" in user and "YOUTH/GENERAL" in user
    assert '"applicant_monthly_income": 1000000' in user
    assert user.rstrip().endswith("[C-1 · 3쪽] 신청자격")
    schema = build_response_schema(CASES[5])
    keys = schema["properties"]["tracks"]["items"]["properties"]["track_key"]["enum"]
    assert keys == ["STUDENT/*", "YOUTH/GENERAL"]


@pytest.mark.parametrize("case", CASES, ids=[c["case_id"] for c in CASES])
def test_exact_answer_scores_full(case: dict[str, Any]) -> None:
    row = score_direct_case(case, _answer(case))

    assert row["diffs"] == []
    assert all(t["exact"] and not t["wrong_eligible_track"] for t in row["tracks"])
    assert row["notice"]["expected"] == row["notice"]["actual"]


def test_wrong_eligible_and_missing_track_are_counted() -> None:
    trap = CASES[1]
    row = score_direct_case(trap, _answer(trap, result="ELIGIBLE", best_rank=1))

    assert row["wrong_eligible_notice"] and row["tracks"][0]["wrong_eligible_track"]
    assert not row["tracks"][0]["exact"]

    missing = score_direct_case(CASES[5], {"tracks": [_answer(CASES[5])["tracks"][0]]})
    assert missing["tracks"][1]["matched"] is False
    assert score_direct_case(CASES[0], None)["failed"]


def test_fields_to_ask_maps_member_id_to_relation() -> None:
    row = score_direct_case(CASES[5], _answer(CASES[5]))

    assert row["tracks"][0]["fields_to_ask"] is True


def test_estimate_credits_uses_rate() -> None:
    rate = ModelRate(input_per_1k=20, output_per_1k=100)

    assert estimate_credits(13_000, rate, chars_per_token=1.3, output_tokens=3000) == 500


class FakeCall:
    def __init__(self, cases: list[dict[str, Any]]):
        self.answers = {c["case_id"]: _answer(c) for c in cases}
        self.calls: list[str] = []

    def __call__(self, model: str, system: str, user: str, schema: dict) -> dict[str, Any]:
        case_id = next(cid for cid in self.answers if f"사례: {cid}" in user)
        self.calls.append(case_id)
        return {
            "output": self.answers[case_id],
            "usage": {"prompt_tokens": 1000, "completion_tokens": 100},
            "seconds": 1.5,
        }


def _texts(tmp_path: Path) -> Path:
    texts = tmp_path / "texts"
    texts.mkdir()
    for notice in ("NV-A-1", "NV-A-2", "NV-B-1"):
        (texts / f"{notice}.md").write_text("[C-1 · 1쪽] 원문", encoding="utf-8")
    return texts


def test_run_reuses_records_and_stops_at_limits(tmp_path: Path) -> None:
    texts, out = _texts(tmp_path), tmp_path / "out"
    rate = ModelRate(20, 100)
    picked = select_cases(CASES, per_product=2)
    fake = FakeCall(picked)

    first = run_direct_judge(picked, texts, out, "gpt-x", rate, call=fake, max_calls=2)
    assert fake.calls == ["A-02", "A-01"] and first["stopped"] == "max_calls"
    assert first["credits"] == pytest.approx(2 * (1000 * 20 + 100 * 100) / 1000)

    second = run_direct_judge(picked, texts, out, "gpt-x", rate, call=fake)
    assert fake.calls == ["A-02", "A-01", "B-01", "B-02"]  # 기록이 있는 두 건은 부르지 않는다
    assert second["reused"] == 2 and second["stopped"] is None
    assert second["stats"]["LH|A"]["track_exact"] == 2
    record = json.loads((out / "gpt-x" / "A-01.json").read_text(encoding="utf-8"))
    assert record["case_id"] == "A-01"

    capped = run_direct_judge(
        picked, texts, tmp_path / "cap", "gpt-x", rate, call=fake, max_credits=30
    )
    assert capped["stopped"] == "max_credits" and capped["calls"] == 1


def test_dry_run_does_not_call(tmp_path: Path) -> None:
    def fail(*args: Any) -> dict[str, Any]:
        raise AssertionError("부르면 안 됨")

    report = run_direct_judge(
        select_cases(CASES, per_product=2),
        _texts(tmp_path),
        tmp_path / "out",
        "gpt-x",
        ModelRate(20, 100),
        call=fail,
        dry_run=True,
    )

    assert report["calls"] == 0 and report["estimated_credits"] > 0
    assert [row["case_id"] for row in report["inputs"]] == ["A-02", "A-01", "B-01", "B-02"]

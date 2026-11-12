"""추출 체크리스트 채점(545)을 작은 가짜 정답·추출 결과로 검사한다."""

import json
from pathlib import Path
from typing import Any

from oinkoink_ai.evaluation.extraction_check import (
    build_markdown,
    list_extracted_numbers,
    list_extracted_schedules,
    main,
    run_extraction_check,
    score_amounts,
    score_documents,
    score_schedules,
)


def _schedule(sid: str, event: str, start: str | None, end: str | None, **extra: Any) -> dict:
    status = "FIXED" if start or end else "TBD"
    return {
        "id": sid,
        "label": sid,
        "event": event,
        "date_status": status,
        "starts_at": start,
        "ends_at": end,
        "page": 1,
        **extra,
    }


def _amount(aid: str, kind: str, value: float, unit: str = "KRW") -> dict[str, Any]:
    return {"id": aid, "kind": kind, "label": aid, "value": value, "unit": unit, "page": 1}


def _doc(did: str, name: str, *aliases: str) -> dict[str, Any]:
    return {"id": did, "name": name, "aliases": list(aliases), "stage": "REVIEW", "page": 1}


def _extraction() -> dict[str, Any]:
    return {
        "notice_version": [{"notice_version_id": "NV-T-1", "notice_date": "2026-10-01"}],
        "schedule_item": [
            {
                "event": "APPLY",
                "date_status": "FIXED",
                "starts_at": "2026-10-12T10:00:00+09:00",
                "ends_at": "2026-10-14T16:00:00+09:00",
            },
            {"event": "APPLY", "date_status": "FIXED", "starts_at": "2026-11-02", "ends_at": None},
            {"event": "OTHER", "date_status": "FIXED", "starts_at": "2026-11-20", "ends_at": None},
            {"event": "CONTRACT", "date_status": "INDIVIDUAL_NOTICE"},
            {
                "event": "DOC_SUBMIT",
                "date_status": "FIXED",
                "starts_at": None,
                "ends_at": "2026-12-01",
            },
        ],
        "lookup_table": [
            {"table_kind": "INCOME_THRESHOLD", "cells": {"1": 3134668, "2": 4517028}},
            {"table_kind": "ASSET_THRESHOLD", "cells": {"0": 345000000}},
        ],
        "rule": [
            {"condition": {"cmp": "<=", "right": {"const": 45420000, "unit": "KRW"}}},
            {"condition": {"cmp": "==", "right": {"const": True, "unit": None}}},
        ],
        "rent_condition": [
            {
                "deposit": 16286000,
                "monthly_rent": 88210,
                "deposit_breakdown": {"down_payment": 814300, "balance": 15471700},
                "exclusive_area_m2": 31.79,
                "max_conversion_deposit": 3000000,
            }
        ],
        "doc_requirement": [
            {"name": "주민등록표등본", "source_label": "주민등록표등본(신청자)"},
            {
                "name": "졸업 관련 증명서",
                "source_label": "(졸업자) 졸업증명서 / (중퇴자) 제적증명서",
                "issue_notes": "졸업예정증명서 또는 수료증",
            },
            {"name": "금융정보 등 제공 동의서", "source_label": "금융정보 등 제공 동의서(별첨2)"},
            {"name": "각서", "source_label": "각서"},
        ],
    }


def test_score_schedules_pairs_by_event_then_dates() -> None:
    expected = [
        _schedule("S01", "NOTICE", "2026-10-01", "2026-10-01"),
        _schedule("S02", "APPLY", "2026-10-12", "2026-10-14"),
        _schedule("S03", "APPLY", "2026-11-02", "2026-11-03"),
        _schedule("S04", "WINNER_ANNOUNCE", "2026-11-20", "2026-11-20"),
        _schedule("S05", "CONTRACT", None, None),
        _schedule("S06", "DOC_SUBMIT", None, "2026-12-01"),
        _schedule("S07", "MOVE_IN", None, None),
    ]

    result = score_schedules(expected, list_extracted_schedules(_extraction()))

    c = result["counts"]
    # 공고일은 notice_date, 하루짜리는 시작일만, 「까지」는 종료일만 있어도 맞다
    assert (c["schedule_dates"], c["schedule_dates_match"]) == (9, 8)
    # S04는 날짜가 같은 OTHER와 짝(종류 다름), S05는 상태 다름, S07은 짝 없음
    assert (c["schedules"], c["schedule_event_match"], c["schedule_status_match"]) == (7, 5, 5)
    assert (c["schedule_unmatched"], c["schedule_extras"]) == (1, 0)
    assert (c["schedule_APPLY"], c["schedule_APPLY_paired"]) == (2, 2)
    assert [m["id"] for m in result["misses"]] == ["S03", "S04", "S05", "S07"]


def test_list_extracted_schedules_keeps_notice_item() -> None:
    extraction = _extraction()
    extraction["schedule_item"].append(
        {"event": "NOTICE", "date_status": "FIXED", "starts_at": "2026-10-01"}
    )

    assert sum(s["event"] == "NOTICE" for s in list_extracted_schedules(extraction)) == 1


def test_score_amounts_uses_kind_columns() -> None:
    expected = [
        _amount("A01", "INCOME", 3134668),
        _amount("A02", "CAR", 45420000),  # 규칙 조건의 상수
        _amount("A03", "DEPOSIT", 814300),  # 계약금
        _amount("A04", "MONTHLY_RENT", 88210),
        _amount("A05", "AREA", 31.794, "M2"),
        _amount("A06", "DEPOSIT", 3000000),  # 전환 한도 칸에만 있다
        _amount("A07", "INCOME", 9999999),
        _amount("A08", "MONTHLY_RENT", 16286000),  # 보증금 칸에만 있다
    ]

    result = score_amounts(expected, list_extracted_numbers(_extraction()))

    c = result["counts"]
    assert (c["amounts"], c["amounts_match"], c["amounts_elsewhere"]) == (8, 5, 2)
    assert (c["amounts_DEPOSIT"], c["amounts_DEPOSIT_match"]) == (2, 1)
    assert [m["id"] for m in result["misses"]] == ["A07"]
    assert {m["id"]: m["found_in"] for m in result["elsewhere"]} == {
        "A06": ["rent:other"],
        "A08": ["rent:deposit"],
    }


def test_score_documents_matches_names_and_bundles() -> None:
    expected = [
        _doc("D01", "주민등록표 등본"),
        _doc("D02", "금융정보 제공 동의서", "금융정보 등 제공 동의서"),
        _doc("D03", "제적증명서"),  # 묶음 서류의 source_label 안(1:1 짝)
        _doc("D04", "수료증"),  # 같은 묶음 서류의 issue_notes 안(「묶음 안」)
        _doc("D05", "임신진단서"),
    ]

    result = score_documents(expected, _extraction()["doc_requirement"])

    c = result["counts"]
    assert (c["documents"], c["documents_match"], c["documents_bundled"]) == (5, 4, 1)
    assert (c["documents_extracted"], c["documents_extra"]) == (4, 1)
    assert [m["id"] for m in result["misses"]] == ["D05"]
    assert result["extras"] == ["각서"]


def test_run_extraction_check_and_main(tmp_path: Path) -> None:
    answers = tmp_path / "answers"
    answers.mkdir()
    answer = {
        "notice_version_id": "NV-T-1",
        "title": "시험 공고",
        "status": "DRAFT",
        "schedules": [_schedule("S01", "APPLY", "2026-10-12", "2026-10-14")],
        "amounts": [_amount("A01", "INCOME", 3134668), _amount("A02", "ASSET", 1)],
        "documents": [_doc("D01", "주민등록표등본")],
    }
    (answers / "NV-T-1.json").write_text(json.dumps(answer, ensure_ascii=False), encoding="utf-8")
    other = {**answer, "notice_version_id": "NV-T-2"}
    (answers / "NV-T-2.json").write_text(json.dumps(other, ensure_ascii=False), encoding="utf-8")
    ext = tmp_path / "ext" / "a"
    ext.mkdir(parents=True)
    (ext / "extraction-result.json").write_text(
        json.dumps(_extraction(), ensure_ascii=False), encoding="utf-8"
    )

    report = run_extraction_check(tmp_path / "ext", answers)

    assert report["missing"] == ["NV-T-2"]
    assert report["total"]["amounts_match"] == 1
    text = build_markdown(report)
    assert "| NV-T-1 | 2/2 | 1/1 | 1/1 | 1/2 | 1/1 | 3/4 |" in text
    assert "- 금액 A02(p.1) ASSET A02: 1 없음" in text
    assert "채점하지 않은 공고: NV-T-2" in text

    out = tmp_path / "out.json"
    code = main(
        ["--extraction-dir", str(tmp_path / "ext"), "--answers-dir", str(answers), "--json"]
        + ["--out", str(out)]
    )
    assert code == 0
    assert json.loads(out.read_text(encoding="utf-8"))["total"]["documents"] == 1

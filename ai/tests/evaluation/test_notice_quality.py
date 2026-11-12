"""새 공고 자동 품질 지표(544)."""

from oinkoink_ai.evaluation.notice_quality import (
    NoticeRows,
    build_markdown,
    build_notice_metrics,
    build_quality_report,
)


def _rows(notice_version_id: str = "NV-A-1", **kwargs) -> NoticeRows:
    defaults = {
        "agency": "LH",
        "supply_type_key": "LH|NATIONAL|국민임대",
        "processing_status": "PARTIALLY_UNRESOLVED",
        "rule_methods": ["ENGINE"] * 4,
        "schedule_statuses": ["FIXED"] * 4,
        "rent_payloads": [{"deposit": 1, "monthly_rent": 1, "exclusive_area_m2": 26.0}],
        "recruit_unit_regions": [True],
        "doc_count": 10,
        "evidence": {"rule": (4, 4), "schedule_item": (4, 4)},
        "bundles": [{"calls": [{}], "attempts": 1, "failures": []}],
    }
    return NoticeRows(notice_version_id=notice_version_id, **{**defaults, **kwargs})


def test_builds_each_metric_from_rows_and_report() -> None:
    rows = _rows(
        rule_methods=["ENGINE", "UNSUPPORTED", "SELF_CHECK", "UNSUPPORTED"],
        schedule_statuses=["FIXED", "TBD", "INDIVIDUAL_NOTICE", "FIXED"],
        rent_payloads=[
            {"deposit": 1000, "monthly_rent": None, "exclusive_area_m2": None},
            {"deposit": None, "monthly_rent": None, "value_status": "PRESENT"},
            {"deposit": None, "monthly_rent": None, "value_status": "NOT_STATED"},
            {"deposit": None, "monthly_rent": None, "value_status": "INDIVIDUAL_NOTICE"},
        ],
        recruit_unit_regions=[True, False],
        evidence={"rule": (3, 4), "schedule_item": (4, 4), "rent_condition": (1, 2)},
        bundles=[
            {"calls": [{}], "attempts": 1, "failures": []},
            {"calls": [{}], "attempts": 2, "failures": ["S6 NO_EVIDENCE: ends_at 월·일 없음"]},
            {"calls": [{}], "attempts": 1, "failures": ["C-ab-0128 NOT_COVERED: 조항"]},
            {"calls": [], "attempts": 0, "failures": []},  # LLM을 부르지 않은 묶음
        ],
    )

    m = build_notice_metrics(rows)

    assert m.first_pass == 1 / 3
    assert m.failure_reasons == {"NO_EVIDENCE": 1, "NOT_COVERED": 1}
    assert m.unsupported == 0.5
    assert m.empty["schedule"] == 0.5
    assert m.empty["rent"] == 0.25  # PRESENT인데 금액이 없는 행만
    assert m.empty["area"] == 1.0
    assert m.empty["region"] == 0.5
    assert m.evidence == 8 / 10
    assert m.counts == {"rules": 4, "schedules": 4, "docs": 10}


def test_empty_denominators_are_not_applicable() -> None:
    m = build_notice_metrics(
        _rows(
            rule_methods=[],
            schedule_statuses=[],
            rent_payloads=[],
            recruit_unit_regions=[],
            evidence={},
            bundles=None,
        )
    )

    assert not m.has_report
    assert m.first_pass is None
    assert m.unsupported is None
    assert set(m.empty.values()) == {None}
    assert m.evidence is None


def test_flags_notices_worse_than_median_with_reasons() -> None:
    normal = [_rows(f"NV-N{i}-1") for i in range(4)]
    bad = _rows(
        "NV-BAD-1",
        rule_methods=["UNSUPPORTED", "ENGINE", "ENGINE", "ENGINE"],
        schedule_statuses=["TBD", "TBD", "FIXED", "FIXED"],
        bundles=[
            {"calls": [{}], "attempts": 2, "failures": []},
            {"calls": [{}], "attempts": 1, "failures": []},
        ],
    )

    report = build_quality_report([build_notice_metrics(r) for r in [*normal, bad]])

    assert [f.notice_version_id for f in report.flagged] == ["NV-BAD-1"]
    reasons = report.flagged[0].reasons
    assert any(r.startswith("첫 시도 통과율 50%") for r in reasons)
    assert any(r.startswith("직접 확인 25%") for r in reasons)
    assert any(r.startswith("빈 칸 일정 50%") for r in reasons)


def test_missing_report_is_counted_but_not_flagged() -> None:
    rows = [_rows(f"NV-N{i}-1") for i in range(3)] + [_rows("NV-LOCAL-1", bundles=None)]

    report = build_quality_report([build_notice_metrics(r) for r in rows])

    assert report.missing_report_count == 1
    assert report.flagged == []


def test_flags_unknown_processing_status() -> None:
    rows = [_rows("NV-N-1"), _rows("NV-X-1", processing_status=None)]

    report = build_quality_report([build_notice_metrics(r) for r in rows])

    assert [(f.notice_version_id, f.reasons) for f in report.flagged] == [
        ("NV-X-1", ["처리 상태 없음"])
    ]


def test_counts_outliers_only_when_product_has_enough_notices() -> None:
    small = [_rows(f"NV-S{i}-1", supply_type_key="SH|HAPPY|행복주택") for i in range(2)]
    small.append(_rows("NV-S9-1", supply_type_key="SH|HAPPY|행복주택", doc_count=100))
    two = [_rows(f"NV-T{i}-1", supply_type_key="GH|HAPPY|경기행복주택") for i in range(1)]
    two.append(_rows("NV-T9-1", supply_type_key="GH|HAPPY|경기행복주택", doc_count=100))

    report = build_quality_report([build_notice_metrics(r) for r in [*small, *two]])

    assert [(f.notice_version_id, f.reasons) for f in report.flagged] == [
        ("NV-S9-1", ["서류 100개(같은 상품 중앙값 10)"])
    ]


def test_batch_targets_use_whole_baseline() -> None:
    rows = [_rows(f"NV-N{i}-1") for i in range(4)]
    rows.append(_rows("NV-NEW-1", rule_methods=["UNSUPPORTED"] * 2 + ["ENGINE"] * 2))

    report = build_quality_report(
        [build_notice_metrics(r) for r in rows], target_ids=["NV-NEW-1"], batch_job_id=8
    )
    text = build_markdown(report)

    assert report.target_count == 1
    assert report.baseline_count == 5
    assert report.baseline["unsupported"] == 0
    assert [f.notice_version_id for f in report.flagged] == ["NV-NEW-1"]
    assert "배치 job 8 1건" in text
    assert "| NV-NEW-1 |" in text
    assert "| NV-N0-1 |" not in text

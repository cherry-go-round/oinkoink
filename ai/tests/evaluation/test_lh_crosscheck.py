"""LH API 대조(786). 예는 11/15 서버 LH 공고에서 본 모양이다."""

from dataclasses import replace
from datetime import date
from typing import Any

from oinkoink_ai.evaluation.lh_crosscheck import (
    ApiComplex,
    ApiHouseType,
    HouseTypeLink,
    LhNotice,
    MismatchKind,
    build_links,
    build_report,
    list_lh_mismatches,
)
from oinkoink_ai.schema.models import RecruitUnit, RentCondition, ScheduleItem, SupplyAllocation

VID = "NV-M08-1"
UNIT = "RU-a"


def _unit(unit_id: str = UNIT, name: str = "울산다운2 A-6블록") -> RecruitUnit:
    return RecruitUnit.model_validate(
        {
            "notice_version_id": VID,
            "recruit_group_id": "RG-M08-1",
            "recruit_unit_id": unit_id,
            "unit_kind": "COMPLEX",
            "name": name,
            "criteria_group": "DEFAULT",
            "natural_key": f"{name}|-",
            "evidence_clause_ids": ["C-b40127b8-0016"],
        }
    )


def _allocation(
    allocation_id: str,
    house_type: str,
    units: int,
    track: str = "youth",
    group: str | None = None,
    waitlist: int | None = None,
) -> SupplyAllocation:
    return SupplyAllocation.model_validate(
        {
            "notice_version_id": VID,
            "supply_allocation_id": allocation_id,
            "recruit_unit_id": UNIT,
            "house_type": house_type,
            "apply_track_id": f"AT-M08-{track}-general",
            "units": units,
            "waitlist_units": waitlist,
            "allocation_group_id": group,
            "evidence_clause_ids": ["C-b40127b8-0016"],
            "natural_key": f"{allocation_id}|{track}",
        }
    )


def _rent(rent_id: str, house_type: str, deposit: int, monthly_rent: int) -> RentCondition:
    return RentCondition.model_validate(
        {
            "notice_version_id": VID,
            "rent_condition_id": rent_id,
            "attach_kind": "HOUSE_TYPE",
            "recruit_unit_id": UNIT,
            "house_type": house_type,
            "applies_if_key": "ALL",
            "rent_structure": "DEPOSIT_MONTHLY",
            "value_status": "PRESENT",
            "amount_basis_date": "2026-10-02",
            "deposit": deposit,
            "monthly_rent": monthly_rent,
            "evidence_clause_ids": ["C-b40127b8-0020"],
            "natural_key": f"{rent_id}|ALL",
        }
    )


def _schedule(item_id: str, event: str, starts_at: str, ends_at: str | None = None) -> ScheduleItem:
    return ScheduleItem.model_validate(
        {
            "notice_version_id": VID,
            "schedule_item_id": item_id,
            "event": event,
            "applies_if_key": "ALL",
            "date_status": "FIXED",
            "starts_at": starts_at,
            "ends_at": ends_at,
            "source_order": 1,
            "source_label": event,
            "evidence_clause_ids": ["C-b40127b8-0044"],
            "natural_key": f"{event}|{item_id}",
        }
    )


API_SCHEDULE = {
    "application_start": "2026-11-23",
    "application_end": "2026-11-25",
    "document_target_announcement": "2026-12-02",
    "winner_announcement": "2026-12-16",
    "contract_start": "2026-12-28",
    "contract_end": "2026-12-30",
}
SCHEDULES = [
    _schedule("SI-apply", "APPLY", "2026-11-23T10:00:00+09:00", "2026-11-25T17:00:00+09:00"),
    _schedule("SI-doc", "DOC_TARGET_ANNOUNCE", "2026-12-02T16:00:00+09:00"),
    _schedule("SI-win", "WINNER_ANNOUNCE", "2026-12-16"),
    _schedule("SI-contract", "CONTRACT", "2026-12-28", "2026-12-30"),
]


def _notice(**overrides: Any) -> LhNotice:
    """울산다운2(21060) 모양: 16은 묶음 하나, 26은 신청 계층별 줄."""
    values: dict[str, Any] = {
        "notice_version_id": "NV-LH-2015122300021060-1",
        "title": "울산다운2 A-6블록 행복주택",
        "by_complex": True,
        "compare_rent": False,
        "units": [_unit()],
        "allocations": [
            _allocation("SA-16-1", "16", 222, "student", group="G-16"),
            _allocation("SA-16-2", "16", 222, "youth", group="G-16"),
            _allocation("SA-26-1", "26", 21, "youth"),
            _allocation("SA-26-2", "26", 39, "other"),
        ],
        "rents": [],
        "schedules": SCHEDULES,
        "complexes": [
            ApiComplex(
                1,
                "울산다운2 A-6블록 행복주택",
                [
                    ApiHouseType("16(대학생,청년)", "16", 16.99, 222),
                    ApiHouseType("26(청년)", "26", 26.52, 21),
                    ApiHouseType("26(주거급여수급자)", "26", 26.52, 39),
                ],
                [API_SCHEDULE],
            )
        ],
        "unit_links": {UNIT: [1]},
        "allocation_links": [
            HouseTypeLink("SA-16-1", 1, "16"),
            HouseTypeLink("SA-16-2", 1, "16"),
            HouseTypeLink("SA-26-1", 1, "26"),
            HouseTypeLink("SA-26-2", 1, "26"),
        ],
    }
    return LhNotice(**(values | overrides))


def _kinds(notice: LhNotice) -> list[MismatchKind]:
    return [m.kind for m in list_lh_mismatches(notice)]


def test_matching_notice_has_no_mismatch() -> None:
    assert list_lh_mismatches(_notice()) == []


def test_complex_count_and_links() -> None:
    notice = _notice(
        units=[_unit(), _unit("RU-b", "잔여세대")],
        allocations=[*_notice().allocations, _allocation("SA-x", "16", 1).model_copy(
            update={"recruit_unit_id": "RU-b"})],
        complexes=[*_notice().complexes, ApiComplex(2, "창원석동"), ApiComplex(3, "창원가포")],
    )  # fmt: skip

    assert sorted(_kinds(notice)) == [
        MismatchKind.COMPLEX_COUNT,
        MismatchKind.COMPLEX_UNLINKED,
        MismatchKind.COMPLEX_UNLINKED,
        MismatchKind.UNIT_UNLINKED,
    ]


def test_no_allocation_is_one_line() -> None:
    # 영구임대 예비입주자 모집 25건: 주택형마다 내지 않고 한 줄로 낸다
    notice = _notice(allocations=[], allocation_links=[])

    assert _kinds(notice) == [MismatchKind.NO_ALLOCATION]


def test_house_type_missing_extra_and_area() -> None:
    # 여수미평1(20897): API 39.87·43.92 ↔ 배정 「31.32」 하나가 43.92에 이어짐
    notice = _notice(
        allocations=[_allocation("SA-1", "31.32", 40), _allocation("SA-2", "26", 5)],
        allocation_links=[HouseTypeLink("SA-1", 1, "26")],
        complexes=[ApiComplex(1, "여수미평1", [ApiHouseType("16(대학생,청년)", "16", 16.99, 0),
                                              ApiHouseType("26(청년)", "26", 26.52, 40),
                                              ApiHouseType("39.8700", "39.87", 39.87, 15)],
                              [API_SCHEDULE])],
    )  # fmt: skip
    found = {(m.kind, m.detail) for m in list_lh_mismatches(notice)}

    # 공급 세대 0인 16은 누락으로 보지 않는다
    assert found == {
        (MismatchKind.HOUSE_TYPE_MISSING, "39.8700"),
        (MismatchKind.HOUSE_TYPE_EXTRA, "26"),
        (MismatchKind.AREA, "31.32 ↔ API 26.52㎡"),
    }


def test_supply_count_marks_repeated_units() -> None:
    # 익산제3(21045): 같은 9호가 신청 유형 다섯 곳에 묶음 없이 반복돼 45가 된다
    allocations = [_allocation(f"SA-{t}", "16", 222, t) for t in ("student", "youth")]
    notice = _notice(
        allocations=allocations,
        allocation_links=[HouseTypeLink(a.supply_allocation_id, 1, "16") for a in allocations],
        complexes=[ApiComplex(1, "울산", [ApiHouseType("16(대학생,청년)", "16", 16.99, 222)],
                              [API_SCHEDULE])],
    )  # fmt: skip

    [mismatch] = list_lh_mismatches(notice)
    assert mismatch.kind == MismatchKind.SUPPLY_COUNT
    assert mismatch.detail == "16: API 222 ↔ 배정 444 (같은 호수가 신청 유형마다 묶음 없이 반복)"


def test_supply_count_accepts_winners_plus_waitlist() -> None:
    # NOW_HSH_CNT는 당첨자+예비자 합이다(울산다운2 16형: 당첨자 122 + 예비자 100 = 222)
    allocations = [
        _allocation("SA-16-1", "16", 122, "student", group="G-16", waitlist=100),
        _allocation("SA-16-2", "16", 122, "youth", group="G-16", waitlist=100),
        _allocation("SA-26-1", "26", 21, "youth"),
        _allocation("SA-26-2", "26", 30, "other", waitlist=5),
    ]
    [mismatch] = list_lh_mismatches(_notice(allocations=allocations))
    # 예비입주자 모집(광주쌍촌)은 API가 예비자 수다
    waitlist_only = [_allocation("SA-26-1", "26", 3, waitlist=60)]
    links = [HouseTypeLink("SA-26-1", 1, "26")]
    complexes = [ApiComplex(1, "광주쌍촌", _notice().complexes[0].house_types[1:], [API_SCHEDULE])]

    assert mismatch.detail == "26: API 60 ↔ 배정 51+예비 5"
    assert not list_lh_mismatches(
        _notice(allocations=waitlist_only, allocation_links=links, complexes=complexes)
    )


def test_multi_piece_link_key_counts_both_pieces() -> None:
    # 「36A/B」 배정은 「36A,36B」 키로 이어진다. API 줄을 두 조각 모두 더한다
    notice = _notice(
        allocations=[_allocation("SA-1", "36A/B", 30)],
        allocation_links=[HouseTypeLink("SA-1", 1, "36A,36B")],
        complexes=[ApiComplex(1, "인천부평", [ApiHouseType("36A", "36A", 36.0, 20),
                                             ApiHouseType("36B", "36B", 36.5, 10)],
                              [API_SCHEDULE])],
    )  # fmt: skip

    assert list_lh_mismatches(notice) == []


def test_schedule_any_matching_date_is_enough() -> None:
    # 신청 유형별로 일정이 여러 줄이면 그중 하나와 같으면 맞다
    extra = _schedule("SI-apply-2", "APPLY", "2026-11-26T10:00:00+09:00")
    notice = _notice(schedules=[*SCHEDULES, extra])

    assert list_lh_mismatches(notice) == []


def test_schedule_differs_or_absent() -> None:
    # 경주(21030) 정정공고: 접수일이 다르다. 평택송화(20973): 계약 일정이 추출에 없다
    # 9999-12-31(미정)은 보지 않는다
    schedules = [
        _schedule("SI-apply", "APPLY", "2026-11-17", "2026-11-25"),
        *SCHEDULES[1:3],
    ]
    api = {**API_SCHEDULE, "winner_announcement": "9999-12-31"}
    notice = _notice(
        schedules=schedules,
        complexes=[ApiComplex(1, "울산", _notice().complexes[0].house_types, [api])],
    )
    found = {(m.kind, m.detail) for m in list_lh_mismatches(notice)}

    assert found == {
        (MismatchKind.SCHEDULE, "application_start 2026-11-23 ↔ 추출 2026-11-17, 2026-11-25"),
        (MismatchKind.SCHEDULE_ABSENT, "contract_start 2026-12-28"),
        (MismatchKind.SCHEDULE_ABSENT, "contract_end 2026-12-30"),
    }


def test_purchase_notice_checks_schedule_only() -> None:
    # 매입·전세: 단지 31곳(호 단위)이라 단지 수·주택형은 보지 않는다
    complexes = [ApiComplex(i, f"주택{i}", (), [API_SCHEDULE]) for i in range(31)]
    notice = _notice(by_complex=False, complexes=complexes, unit_links={})

    assert list_lh_mismatches(notice) == []


def test_sale_conversion_rent_amounts() -> None:
    # 대구 리츠(61191, 060): API 보증금·월임대료가 이어진 임대조건 행에 있어야 한다
    houses = [ApiHouseType("59.9100A", "59.91A", 59.91, None, 30_000_000, 430_000),
              ApiHouseType("74.9700A", "74.97A", 74.97, None, 55_620_000, 597_400)]  # fmt: skip
    notice = _notice(
        compare_rent=True,
        allocations=[_allocation("SA-1", "59.9100A", 4), _allocation("SA-2", "74.9700A", 2)],
        allocation_links=[HouseTypeLink("SA-1", 1, "59.91A"), HouseTypeLink("SA-2", 1, "74.97A")],
        rents=[_rent("RC-1", "59.9100A", 30_000_000, 430_000),
               _rent("RC-2", "74.9700A", 55_620_000, 600_000)],
        rent_links=[HouseTypeLink("RC-1", 1, "59.91A"), HouseTypeLink("RC-2", 1, "74.97A")],
        complexes=[ApiComplex(1, "대구테크노A-10", houses, [API_SCHEDULE])],
    )  # fmt: skip

    [mismatch] = list_lh_mismatches(notice)
    assert mismatch.kind == MismatchKind.RENT_060
    assert mismatch.detail == "74.9700A: API 55620000/597400 ↔ 추출 55620000/600000"


def test_report_counts_notices_and_rows() -> None:
    report = build_report([_notice(), _notice(allocations=[], allocation_links=[])])

    assert report.checked == 2 and report.by_complex == 2
    assert report.summary["NO_ALLOCATION"] == {"notices": 1, "rows": 1}
    assert report.summary["SCHEDULE"] == {"notices": 0, "rows": 0}
    assert [len(n["mismatches"]) for n in report.notices] == [0, 1]


def test_report_rates_have_checked_and_mismatched_per_unit() -> None:
    # -817: 일치율 = 1 - 어긋남 / 본 수. 최근 수집 공고는 따로 묶는다
    recent = replace(_notice(), first_extracted_on=date(2026, 11, 14))
    old = replace(
        _notice(allocations=[], allocation_links=[]), first_extracted_on=date(2026, 11, 3)
    )
    report = build_report([recent, old], recent_since=date(2026, 11, 13))

    assert report.recent == 1
    assert report.rates["all"]["allocation"] == {"checked": 2, "mismatched": 1, "match_rate": 0.5}
    assert report.rates["recent"]["allocation"]["match_rate"] == 1.0
    # API 일정 6칸이 공고마다 있다
    assert report.rates["all"]["schedule"]["checked"] == 12
    assert report.rates["recent"]["supply_count"] == {
        "checked": 2,
        "mismatched": 0,
        "match_rate": 1.0,
    }


def test_build_links_uses_784_rules_without_stored_links() -> None:
    # 차수 0에는 저장된 연결이 없어 784 규칙으로 그 자리에서 잇는다
    notice = _notice()
    unit_links, allocation_links, rent_links = build_links(
        notice.units, notice.allocations, [], notice.complexes
    )

    assert unit_links == {UNIT: [1]}
    assert sorted((link.row_id, link.key) for link in allocation_links) == [
        ("SA-16-1", "16"),
        ("SA-16-2", "16"),
        ("SA-26-1", "26"),
        ("SA-26-2", "26"),
    ]
    assert rent_links == []

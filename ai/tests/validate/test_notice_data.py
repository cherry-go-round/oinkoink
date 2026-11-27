"""공고 단위 마무리의 데이터 객체(230): 모집단위 합치기, 경로 맞추기, 같은 키, 선정방식 ④."""

import hashlib
from datetime import date, datetime

from oinkoink_ai.extract.convert import PENDING_TRACK_ID
from oinkoink_ai.extract.notice_prep import NoticePrep
from oinkoink_ai.extract.rules import DataExtraction
from oinkoink_ai.schema.codes import (
    ApplicantType,
    ApplyUnit,
    DateStatus,
    NoticeDateCertainty,
    RecruitUnitKind,
    SupplyClass,
    TimeQualifier,
    ValueStatus,
)
from oinkoink_ai.schema.models import (
    ApplyTrack,
    LeaseTerm,
    RecruitGroup,
    RecruitUnit,
    RentCondition,
    ScheduleItem,
    SelectionMethod,
    SupplyAllocation,
)
from oinkoink_ai.validate.notice_data import finish_notice_data

NV = "NV-SH1-1"
EVIDENCE = ["C-aaaaaaaa-0001"]


def _track(applicant: ApplicantType, supply: SupplyClass, label: str) -> ApplyTrack:
    return ApplyTrack(
        apply_track_id=f"AT-SH1-{applicant.value.lower()}-{supply.value.lower()}",
        notice_version_id=NV,
        applicant_type=applicant,
        supply_class=supply,
        criteria_group="DEFAULT",
        apply_unit=ApplyUnit.HOUSE_TYPE,
        source_label=label,
        evidence_clause_ids=EVIDENCE,
        natural_key=f"{applicant.value}|{supply.value}|DEFAULT",
    )


YOUTH = _track(ApplicantType.YOUTH, SupplyClass.GENERAL, "청년")
ELDERLY = _track(ApplicantType.ELDERLY, SupplyClass.GENERAL, "고령자")


def _prep(*tracks: ApplyTrack) -> NoticePrep:
    group = RecruitGroup(
        recruit_group_id="RG-SH1-1",
        notice_version_id=NV,
        name="전체",
        display_order=1,
        evidence_clause_ids=EVIDENCE,
        natural_key="전체",
    )
    whole = RecruitUnit(
        recruit_unit_id="RU-SH1-1",
        notice_version_id=NV,
        recruit_group_id=group.recruit_group_id,
        unit_kind=RecruitUnitKind.COMPLEX,
        name="전체",
        criteria_group="DEFAULT",
        evidence_clause_ids=EVIDENCE,
        natural_key="전체",
    )
    return NoticePrep(
        notice_date=date(2026, 8, 28),
        notice_date_certainty=NoticeDateCertainty.CONFIRMED,
        notice_date_clause_ids=[],
        apply_tracks=list(tracks),
        recruit_groups=[group],
        recruit_units=[whole],
        track_words={t.apply_track_id: (t.source_label, "일반") for t in tracks},
    )


def _uid(natural_key: str) -> str:
    """확정된 모집단위 id: 공고 버전과 공백을 뺀 이름표의 sha1 앞 8자(770)."""
    digest = hashlib.sha1("".join(natural_key.split()).encode()).hexdigest()[:8]
    return f"RU-{NV.removeprefix('NV-')}-{digest}"


GANGDONG = _uid("강동리엔파크 11단지|강동구")
INSUBONG = _uid("인수봉로 72길 15-18 해피하우스|강동구")


def _unit(unit_id: str, name: str = "강동리엔파크 11단지", evidence=EVIDENCE) -> RecruitUnit:
    return RecruitUnit(
        recruit_unit_id=unit_id,
        notice_version_id=NV,
        recruit_group_id="RG-PENDING",
        unit_kind=RecruitUnitKind.COMPLEX,
        name=name,
        sigungu="강동구",
        criteria_group="DEFAULT",
        evidence_clause_ids=list(evidence),
        natural_key=f"{name}|강동구",
    )


def _allocation(allocation_id: str, unit_id: str, units: int = 4) -> SupplyAllocation:
    return SupplyAllocation(
        supply_allocation_id=allocation_id,
        notice_version_id=NV,
        recruit_unit_id=unit_id,
        house_type="29S",
        apply_track_id=PENDING_TRACK_ID,
        units=units,
        evidence_clause_ids=EVIDENCE,
        natural_key="임시",
    )


def _rent(rent_id: str, unit_id: str, deposit: int = 84_960_000) -> RentCondition:
    return RentCondition(
        rent_condition_id=rent_id,
        notice_version_id=NV,
        attach_kind="HOUSE_TYPE",
        recruit_unit_id=unit_id,
        house_type="29",
        applies_if_key="INCOME=PRESENT",
        rent_structure="DEPOSIT_MONTHLY",
        deposit=deposit,
        value_status="PRESENT",
        amount_basis_date=date(2026, 8, 28),
        evidence_clause_ids=EVIDENCE,
        natural_key="임시",
    )


def _schedule(item_id: str, event: str = "APPLY", order: int = 1) -> ScheduleItem:
    return ScheduleItem(
        schedule_item_id=item_id,
        notice_version_id=NV,
        event=event,
        applies_if_key="ALL",
        date_status="FIXED",
        starts_at="2026-09-09",
        source_order=order,
        source_label="인터넷 청약",
        evidence_clause_ids=EVIDENCE,
        natural_key="임시",
    )


def _selection(method_id: str, steps: list[str], **changes) -> SelectionMethod:
    values = dict(
        selection_method_id=method_id,
        apply_track_id=PENDING_TRACK_ID,
        steps=steps,
        evidence_clause_ids=EVIDENCE,
    )
    return SelectionMethod(**(values | changes))


def test_units_from_bundles_are_merged_and_refs_renamed() -> None:
    first = DataExtraction(
        bundle_id="B11",
        recruit_units=[_unit("RU-a-B11-01")],
        supply_allocations=[_allocation("SA-a-B11-01", "RU-a-B11-01")],
        track_labels={"SA-a-B11-01": "ELDERLY|GENERAL|DEFAULT"},
    )
    second = DataExtraction(
        bundle_id="B12-1",
        recruit_units=[_unit("RU-a-B12-1-01", evidence=["C-aaaaaaaa-0002"])],
        rent_conditions=[_rent("RC-a-B12-1-01", "RU-a-B12-1-01")],
        track_labels={"RC-a-B12-1-01": "YOUTH|GENERAL|DEFAULT"},
    )
    data = finish_notice_data([first, second], [], _prep(YOUTH, ELDERLY))

    [unit] = data.recruit_units
    assert unit.recruit_unit_id == GANGDONG and unit.recruit_group_id == "RG-SH1-1"
    assert unit.evidence_clause_ids == ["C-aaaaaaaa-0001", "C-aaaaaaaa-0002"]
    [allocation] = data.supply_allocations
    assert allocation.apply_track_id == ELDERLY.apply_track_id
    assert allocation.natural_key == "강동리엔파크 11단지|강동구|29S|ELDERLY|GENERAL|DEFAULT"
    [rent] = data.rent_conditions
    assert rent.recruit_unit_id == GANGDONG  # 다른 묶음의 같은 모집단위로 바뀐다
    assert rent.apply_track_id == YOUTH.apply_track_id
    assert rent.natural_key == "강동리엔파크 11단지|강동구|29|INCOME=PRESENT|YOUTH|GENERAL|DEFAULT"


def test_unit_named_with_bundle_id_moves_to_first_unit() -> None:
    """338 793: 묶음 id가 이름인 모집단위를 빼고 공급 배정을 진짜 모집단위로 옮긴다."""
    data = finish_notice_data(
        [
            DataExtraction(bundle_id="B11", recruit_units=[_unit("RU-a-B11-01")]),
            DataExtraction(
                bundle_id="B24-2",
                recruit_units=[_unit("RU-a-B24-01", name="B24-2")],
                supply_allocations=[_allocation("SA-a-B24-01", "RU-a-B24-01")],
                track_labels={"SA-a-B24-01": "YOUTH|GENERAL|DEFAULT"},
            ),
        ],
        [],
        _prep(YOUTH),
    )

    assert [u.recruit_unit_id for u in data.recruit_units] == [GANGDONG]
    assert data.supply_allocations[0].recruit_unit_id == GANGDONG
    assert any("묶음 id(B24-2)" in mark for mark in data.marks)


def test_only_bundle_id_units_are_kept() -> None:
    """진짜 모집단위가 없으면 옮길 곳이 없어 그대로 둔다."""
    extraction = DataExtraction(bundle_id="B24", recruit_units=[_unit("RU-a-B24-01", name="B24")])
    data = finish_notice_data([extraction], [], _prep(YOUTH))

    assert [u.recruit_unit_id for u in data.recruit_units] == [_uid("B24|강동구")]


def test_units_with_same_road_address_are_merged() -> None:
    """596 SH 311965: 위치도 절이 같은 단지를 다른 이름·빈 위치로 한 번 더 냈다."""
    located = _unit("RU-a-B01-01", name="인수봉로 72길 15-18 해피하우스")
    data = finish_notice_data(
        [
            DataExtraction(
                bundle_id="B02",
                recruit_units=[
                    _unit("RU-a-B02-01", name="신혼부부 2 차 ( 인수봉로 72 길 15-18)").model_copy(
                        update={"sigungu": None, "natural_key": "신혼부부 2차|-"}
                    ),
                    _unit("RU-a-B02-02", name="삼양로 123길 40-8 해피하우스"),
                ],
                rent_conditions=[_rent("RC-a-B02-01", "RU-a-B02-01")],
                track_labels={"RC-a-B02-01": "YOUTH|GENERAL|DEFAULT"},
            ),
            DataExtraction(
                bundle_id="B01",
                recruit_units=[located, _unit("RU-a-B01-02", name="삼양로 123길 40-12 해피하우스")],
            ),
        ],
        [],
        _prep(YOUTH),
    )

    # 위치 칸이 찬 쪽이 남고, 번지가 다른 주소(40-8·40-12)는 따로 둔다
    assert [u.recruit_unit_id for u in data.recruit_units] == [
        _uid("삼양로 123길 40-8 해피하우스|강동구"),
        INSUBONG,
        _uid("삼양로 123길 40-12 해피하우스|강동구"),
    ]
    assert data.rent_conditions[0].recruit_unit_id == INSUBONG
    assert any("같은 주소 모집단위 RU-a-B02-01" in mark for mark in data.marks)


def test_merged_unit_names_drop_unit_numbers() -> None:
    """613 SH 311965: LLM이 호수를 이름에 붙여 호마다 단위를 냈다. 합친 단위는 건물 전체다."""
    data = finish_notice_data(
        [
            DataExtraction(
                bundle_id="B01",
                recruit_units=[
                    _unit("RU-a-B01-01", name="인수봉로 72길 15-18 해피하우스 202호"),
                    _unit("RU-a-B01-02", name="인수봉로 72길 15-18 해피하우스 303호"),
                    _unit("RU-a-B01-03", name="삼양로 123길 40-8 해피하우스 402호"),
                ],
                rent_conditions=[_rent("RC-a-B01-01", "RU-a-B01-02")],
                track_labels={"RC-a-B01-01": "YOUTH|GENERAL|DEFAULT"},
            )
        ],
        [],
        _prep(YOUTH),
    )

    # 호수가 하나뿐인 건물(402호)은 그대로 둔다. 순서도 그대로다
    assert [(u.recruit_unit_id, u.name, u.natural_key) for u in data.recruit_units] == [
        (INSUBONG, "인수봉로 72길 15-18 해피하우스", "인수봉로 72길 15-18 해피하우스|강동구"),
        (
            _uid("삼양로 123길 40-8 해피하우스 402호|강동구"),
            "삼양로 123길 40-8 해피하우스 402호",
            "삼양로 123길 40-8 해피하우스 402호|강동구",
        ),
    ]
    [rent] = data.rent_conditions
    assert rent.recruit_unit_id == INSUBONG
    assert rent.natural_key.startswith("인수봉로 72길 15-18 해피하우스|강동구|")


def test_units_without_road_address_are_not_merged_by_address() -> None:
    data = finish_notice_data(
        [
            DataExtraction(
                bundle_id="B01",
                recruit_units=[_unit("RU-a-B01-01"), _unit("RU-a-B01-02", name="김제하동")],
            )
        ],
        [],
        _prep(YOUTH),
    )

    assert len(data.recruit_units) == 2


def test_no_units_keeps_whole_notice_unit() -> None:
    data = finish_notice_data([DataExtraction(bundle_id="B02")], [], _prep(YOUTH))

    assert [u.recruit_unit_id for u in data.recruit_units] == ["RU-SH1-1"]


def test_unit_id_stays_when_bundle_and_order_change() -> None:
    """770: 재추출로 묶음 번호·순번·순서가 달라져도 이름표가 같은 모집단위는 id가 같다."""
    before = finish_notice_data(
        [
            DataExtraction(
                bundle_id="B11",
                recruit_units=[_unit("RU-a-B11-01"), _unit("RU-a-B11-02", name="김제하동")],
                supply_allocations=[_allocation("SA-a-B11-01", "RU-a-B11-02")],
                rent_conditions=[_rent("RC-a-B11-01", "RU-a-B11-02")],
                track_labels={
                    "SA-a-B11-01": "YOUTH|GENERAL|DEFAULT",
                    "RC-a-B11-01": "YOUTH|GENERAL|DEFAULT",
                },
            )
        ],
        [],
        _prep(YOUTH),
    )
    after = finish_notice_data(
        [
            DataExtraction(
                bundle_id="B14",
                recruit_units=[_unit("RU-b-B14-01", name="김제하동"), _unit("RU-b-B14-02")],
                supply_allocations=[_allocation("SA-b-B14-01", "RU-b-B14-01")],
                rent_conditions=[_rent("RC-b-B14-01", "RU-b-B14-01")],
                track_labels={
                    "SA-b-B14-01": "YOUTH|GENERAL|DEFAULT",
                    "RC-b-B14-01": "YOUTH|GENERAL|DEFAULT",
                },
            )
        ],
        [],
        _prep(YOUTH),
    )

    ids = {u.name: u.recruit_unit_id for u in before.recruit_units}
    assert ids == {"강동리엔파크 11단지": GANGDONG, "김제하동": _uid("김제하동|강동구")}
    assert {u.name: u.recruit_unit_id for u in after.recruit_units} == ids
    # 공급 배정·임대조건도 새 id를 가리킨다
    for data in (before, after):
        assert data.supply_allocations[0].recruit_unit_id == ids["김제하동"]
        assert data.rent_conditions[0].recruit_unit_id == ids["김제하동"]


def test_unit_id_ignores_spaces_in_natural_key() -> None:
    """770: LLM이 이름의 띄어쓰기만 달리 내도 같은 id다. 이름표는 낸 그대로 둔다."""
    data = finish_notice_data(
        [
            DataExtraction(
                bundle_id="B11", recruit_units=[_unit("RU-a-B11-01", name="강동리엔파크11단지")]
            )
        ],
        [],
        _prep(YOUTH),
    )

    [unit] = data.recruit_units
    assert unit.recruit_unit_id == GANGDONG
    assert unit.natural_key == "강동리엔파크11단지|강동구"


def test_common_allocation_is_split_per_track_in_one_group() -> None:
    extraction = DataExtraction(
        bundle_id="B11",
        recruit_units=[_unit("RU-a-B11-01")],
        supply_allocations=[_allocation("SA-a-B11-01", "RU-a-B11-01", units=10)],
        track_labels={"SA-a-B11-01": ""},
    )
    data = finish_notice_data([extraction], [], _prep(YOUTH, ELDERLY))

    tracks = [(a.supply_allocation_id, a.apply_track_id) for a in data.supply_allocations]
    assert tracks == [
        ("SA-a-B11-01", YOUTH.apply_track_id),
        ("SA-a-B11-01-2", ELDERLY.apply_track_id),
    ]
    assert {a.allocation_group_id for a in data.supply_allocations} == {"SA-a-B11-01"}
    assert {a.units for a in data.supply_allocations} == {10}  # 나눠 쓰는 총수(3.2 P33)


def test_unmatched_allocation_is_dropped_and_rent_becomes_common() -> None:
    extraction = DataExtraction(
        bundle_id="B11",
        recruit_units=[_unit("RU-a-B11-01")],
        supply_allocations=[_allocation("SA-a-B11-01", "RU-a-B11-01")],
        rent_conditions=[_rent("RC-a-B11-01", "RU-a-B11-01")],
        track_labels={"SA-a-B11-01": "주거급여수급자", "RC-a-B11-01": "주거급여수급자"},
    )
    data = finish_notice_data([extraction], [], _prep(YOUTH, ELDERLY))

    assert data.supply_allocations == []
    assert data.rent_conditions[0].apply_track_id is None
    assert any("못 맞춰 버림" in m for m in data.marks)
    assert any("못 맞춰 공통으로 둠" in m for m in data.marks)


def test_other_schedules_with_different_labels_are_all_kept() -> None:
    """코드 없는 일정끼리 키가 같으면 한쪽이 버려졌다(전북 "대상주택 게시"·"주택열람")."""
    posting = _schedule("SI-1", "OTHER").model_copy(update={"source_label": "대상주택 게시"})
    viewing = _schedule("SI-2", "OTHER").model_copy(
        update={"source_label": "주택열람", "starts_at": date(2026, 10, 10)}
    )
    extraction = DataExtraction("B01", schedule_items=[posting, viewing])

    items = finish_notice_data([extraction], [], _prep(YOUTH)).schedule_items

    assert [i.natural_key for i in items] == ["OTHER|ALL|대상주택게시", "OTHER|ALL|주택열람"]


def test_same_key_merges_or_gets_hash() -> None:
    extraction = DataExtraction(
        bundle_id="B12-1",
        recruit_units=[_unit("RU-a-B12-1-01")],
        rent_conditions=[
            _rent("RC-a-B12-1-01", "RU-a-B12-1-01"),
            _rent("RC-a-B12-1-02", "RU-a-B12-1-01"),  # 같은 내용 → 합침
            _rent("RC-a-B12-1-03", "RU-a-B12-1-01", deposit=80_240_000),  # 다른 내용 → 해시
        ],
        schedule_items=[_schedule("SI-a-B12-1-01"), _schedule("SI-a-B12-1-02", "NOTICE", 7)],
    )
    data = finish_notice_data([extraction], [], _prep(YOUTH))

    keys = [r.natural_key for r in data.rent_conditions]
    assert len(keys) == 2 and keys[1].startswith(f"{keys[0]}|")
    assert [s.source_order for s in data.schedule_items] == [1, 2]
    assert [s.natural_key for s in data.schedule_items] == ["APPLY|ALL", "NOTICE|ALL"]


def test_selection_methods_merge_per_track() -> None:
    rank = _selection("SM-a-B04-01", ["RANK"], rank_mode="APPLICANT_CHOICE", rank_changeable=False)
    points = _selection(
        "SM-a-B07-01", ["RANK", "POINTS", "LOTTERY"], tie_breaker="배점 다득점 순", rank_mode="FACT"
    )
    data = finish_notice_data([], [(rank, ""), (points, "YOUTH|GENERAL|DEFAULT")], _prep(YOUTH))

    [method] = data.selection_methods
    assert method.selection_method_id == "SM-SH1-youth-general"
    assert method.apply_track_id == YOUTH.apply_track_id
    assert method.steps == ["RANK", "POINTS", "LOTTERY"]
    assert (method.tie_breaker, method.rank_mode) == ("배점 다득점 순", "APPLICANT_CHOICE")
    assert any("rank_mode: 묶음끼리 값이 다름" in m for m in data.marks)


def test_common_selection_goes_to_every_track() -> None:
    method = _selection("SM-a-B30-01", ["RANK", "LOTTERY"])
    data = finish_notice_data([], [(method, "")], _prep(YOUTH, ELDERLY))

    assert [m.apply_track_id for m in data.selection_methods] == [
        YOUTH.apply_track_id,
        ELDERLY.apply_track_id,
    ]


def test_same_schedule_from_table_row_wins_over_overview() -> None:
    overview = _schedule("SI-a-B02-05", "WINNER_ANNOUNCE").model_copy(
        update={"starts_at": date(2026, 11, 2)}  # 일정 그림을 잘못 읽은 날짜
    )
    table = _schedule("SI-a-B08-04", "WINNER_ANNOUNCE").model_copy(
        update={
            "starts_at": datetime(2026, 12, 14, 16, 0),
            "evidence_clause_ids": ["C-aaaaaaaa-0044-r005"],
        }
    )
    extraction = DataExtraction(bundle_id="B02", schedule_items=[overview, table])
    data = finish_notice_data([extraction], [], _prep(YOUTH))

    [item] = data.schedule_items
    assert item.schedule_item_id == "SI-a-B08-04" and item.natural_key == "WINNER_ANNOUNCE|ALL"
    assert any("SI-a-B02-05 대신 SI-a-B08-04를 씀" in m for m in data.marks)


def test_same_cell_schedules_with_different_days_are_all_kept() -> None:
    """660: 인터넷 신청자의 서류제출 방법 셋(같은 표 칸, 날짜가 다름)이 모두 남는다(LH 26)."""
    row = ["C-aaaaaaaa-0080-r001"]

    def submit(item_id: str, label: str, day: int) -> ScheduleItem:
        return _schedule(item_id, "DOC_SUBMIT").model_copy(
            update={
                "applies_if_key": "CHANNEL=ONLINE",
                "source_label": label,
                "starts_at": date(2026, 12, day),
                "evidence_clause_ids": row,
            }
        )

    items = [
        submit("SI-a-B14-04", "서류제출기간 인터넷(PC,모바일)", 7),
        submit("SI-a-B14-05", "서류제출기간 등기우편", 7),  # 같은 날 → 합친다
        submit("SI-a-B14-06", "서류제출기간 현장제출", 10),
    ]
    data = finish_notice_data([DataExtraction("B14", schedule_items=items)], [], _prep(YOUTH))

    assert [i.natural_key for i in data.schedule_items] == [
        "DOC_SUBMIT|CHANNEL=ONLINE",
        "DOC_SUBMIT|CHANNEL=ONLINE|서류제출기간현장제출",
    ]


def test_overview_schedule_covered_by_detailed_rows_is_dropped() -> None:
    """660: 개요 절의 「인터넷 청약접수」(ALL)·「1순위」(RANK=1)가 경로·순위별 줄과 겹치면 뺀다."""

    def item(item_id: str, key: str, day: int, event: str = "APPLY") -> ScheduleItem:
        return _schedule(item_id, event).model_copy(
            update={"applies_if_key": key, "starts_at": date(2026, 11, day)}
        )

    overview = DataExtraction(
        "B06",
        schedule_items=[
            item("SI-a-B06-01", "ALL", 16),  # 겹침 → 뺌
            item("SI-a-B06-02", "RANK=1", 16),  # 겹침 → 뺌
            item("SI-a-B06-03", "RANK=2", 17),  # 더 자세한 줄이 다른 날 → 둠
            item("SI-a-B06-04", "ALL", 20, "WINNER_ANNOUNCE"),  # 다른 일정 → 둠
        ],
    )
    table = DataExtraction(
        "B08",
        schedule_items=[
            item("SI-a-B08-01", "CHANNEL=ONLINE,RANK=1", 16),
            item("SI-a-B08-02", "CHANNEL=ONSITE,RANK=1", 16),
            item("SI-a-B08-03", "CHANNEL=ONLINE,RANK=2", 18),
        ],
    )
    data = finish_notice_data([overview, table], [], _prep(YOUTH))

    assert [i.schedule_item_id for i in data.schedule_items] == [
        "SI-a-B06-03",
        "SI-a-B06-04",
        "SI-a-B08-01",
        "SI-a-B08-02",
        "SI-a-B08-03",
    ]
    assert any("SI-a-B06-01: 더 자세한" in m for m in data.marks)


def _timed(item_id: str, key: str, start: datetime | date, end: datetime | date) -> ScheduleItem:
    return _schedule(item_id).model_copy(
        update={"applies_if_key": key, "starts_at": start, "ends_at": end}
    )


ONLINE_START, ONLINE_END = datetime(2026, 11, 10, 10), datetime(2026, 11, 12, 17)


def test_online_pc_and_mobile_rows_merge_into_one_online_row() -> None:
    """691 동탄: 요약 ALL·표 ONLINE·신청방법 절 PC·모바일·현장 다섯 줄 → 인터넷·현장 두 줄."""
    summary = DataExtraction(
        "B01",
        schedule_items=[_timed("SI-a-B01-01", "ALL", date(2026, 11, 10), date(2026, 11, 12))],
    )
    table = DataExtraction(
        "B33",
        schedule_items=[
            _timed("SI-a-B33-01", "CHANNEL=ONLINE", ONLINE_START, ONLINE_END).model_copy(
                update={"evidence_clause_ids": ["C-aaaaaaaa-0033-r001"]}
            )
        ],
    )
    method = DataExtraction(
        "B38",
        schedule_items=[
            _timed("SI-a-B38-01", "CHANNEL=ONLINE_PC", ONLINE_START, ONLINE_END),
            _timed("SI-a-B38-02", "CHANNEL=ONLINE_MOBILE", ONLINE_START, ONLINE_END),
        ],
    )
    onsite = DataExtraction(
        "B39",
        schedule_items=[
            _timed(
                "SI-a-B39-01",
                "CHANNEL=ONSITE",
                datetime(2026, 11, 12, 10),
                datetime(2026, 11, 12, 16),
            )
        ],
    )
    data = finish_notice_data([summary, table, method, onsite], [], _prep(YOUTH))

    rows = [(i.schedule_item_id, i.applies_if_key) for i in data.schedule_items]
    assert rows == [("SI-a-B33-01", "CHANNEL=ONLINE"), ("SI-a-B39-01", "CHANNEL=ONSITE")]
    online = data.schedule_items[0]
    assert online.natural_key == "APPLY|CHANNEL=ONLINE"
    assert online.evidence_clause_ids == ["C-aaaaaaaa-0033-r001", EVIDENCE[0]]
    assert any("SI-a-B38-01(CHANNEL=ONLINE_PC): 같은 인터넷 접수" in m for m in data.marks)


def test_pc_and_mobile_rows_alone_become_online_and_keep_rank() -> None:
    method = DataExtraction(
        "B38",
        schedule_items=[
            _timed("SI-a-B38-01", "CHANNEL=ONLINE_PC,RANK=1", ONLINE_START, ONLINE_END),
            _timed("SI-a-B38-02", "RANK=1,CHANNEL=ONLINE_MOBILE", ONLINE_START, ONLINE_END),
            _timed("SI-a-B38-03", "CHANNEL=ONLINE_MOBILE,RANK=2", ONLINE_START, ONLINE_END),
        ],
    )
    data = finish_notice_data([method], [], _prep(YOUTH))

    assert [(i.schedule_item_id, i.applies_if_key) for i in data.schedule_items] == [
        ("SI-a-B38-01", "CHANNEL=ONLINE,RANK=1"),
        ("SI-a-B38-03", "CHANNEL=ONLINE_MOBILE,RANK=2"),  # 순위가 달라 그대로 둔다
    ]


def test_online_rows_with_different_times_or_offline_channels_are_kept() -> None:
    midnight = datetime(2026, 11, 12, 23, 59)
    method = DataExtraction(
        "B38",
        schedule_items=[
            _timed("SI-a-B38-01", "CHANNEL=ONLINE_PC", ONLINE_START, ONLINE_END),
            _timed("SI-a-B38-02", "CHANNEL=ONLINE_MOBILE", ONLINE_START, midnight),  # 시각이 다름
            _timed("SI-a-B38-03", "CHANNEL=VISIT", ONLINE_START, ONLINE_END),  # 방문은 안 합침
        ],
    )
    data = finish_notice_data([method], [], _prep(YOUTH))

    assert [i.applies_if_key for i in data.schedule_items] == [
        "CHANNEL=ONLINE_PC",
        "CHANNEL=ONLINE_MOBILE",
        "CHANNEL=VISIT",
    ]


def test_online_row_without_time_takes_time_from_merged_row() -> None:
    method = DataExtraction(
        "B38",
        schedule_items=[
            _timed("SI-a-B38-01", "CHANNEL=ONLINE", date(2026, 11, 10), date(2026, 11, 12)),
            _timed("SI-a-B38-02", "CHANNEL=ONLINE_PC", ONLINE_START, ONLINE_END),
        ],
    )
    data = finish_notice_data([method], [], _prep(YOUTH))

    [online] = data.schedule_items
    assert (online.applies_if_key, online.starts_at, online.ends_at) == (
        "CHANNEL=ONLINE",
        ONLINE_START,
        ONLINE_END,
    )


ONSITE_START, ONSITE_END = datetime(2026, 11, 24, 10), datetime(2026, 11, 24, 16)


def test_onsite_and_visit_rows_from_other_bundles_merge_into_one() -> None:
    """839 GH 843: 표 ONSITE·신청방법 절 VISIT의 같은 현장 접수 → 한 줄, 근거 합침."""
    table = DataExtraction(
        "B08",
        schedule_items=[
            _timed("SI-a-B08-02", "CHANNEL=ONSITE,RANK=1", ONSITE_START, ONSITE_END).model_copy(
                update={"evidence_clause_ids": ["C-aaaaaaaa-0008-r002"]}
            ),
            _timed("SI-a-B08-04", "CHANNEL=ONSITE,RANK=2", ONSITE_START, ONSITE_END),
        ],
    )
    method = DataExtraction(
        "B09",
        schedule_items=[
            _timed("SI-a-B09-01", "CHANNEL=VISIT,RANK=1", ONSITE_START, ONSITE_END),
        ],
    )
    data = finish_notice_data([table, method], [], _prep(YOUTH))

    rows = [(i.schedule_item_id, i.applies_if_key) for i in data.schedule_items]
    assert rows == [
        ("SI-a-B08-02", "CHANNEL=ONSITE,RANK=1"),
        ("SI-a-B08-04", "CHANNEL=ONSITE,RANK=2"),  # 순위가 달라 그대로
    ]
    assert data.schedule_items[0].evidence_clause_ids == ["C-aaaaaaaa-0008-r002", EVIDENCE[0]]
    assert any("SI-a-B09-01(CHANNEL=VISIT,RANK=1): 같은 현장·방문 접수" in m for m in data.marks)


def test_onsite_and_visit_rows_are_kept_in_same_bundle_or_at_other_times() -> None:
    same_bundle = DataExtraction(
        "B09",
        schedule_items=[
            _timed("SI-a-B09-01", "CHANNEL=ONSITE", ONSITE_START, ONSITE_END),
            _timed("SI-a-B09-02", "CHANNEL=VISIT", ONSITE_START, ONSITE_END),  # 원문이 나눔
        ],
    )
    data = finish_notice_data([same_bundle], [], _prep(YOUTH))
    assert [i.schedule_item_id for i in data.schedule_items] == ["SI-a-B09-01", "SI-a-B09-02"]

    table = DataExtraction(
        "B08",
        schedule_items=[_timed("SI-a-B08-01", "CHANNEL=ONSITE", ONSITE_START, ONSITE_END)],
    )
    later = DataExtraction(
        "B10",
        schedule_items=[
            _timed("SI-a-B10-01", "CHANNEL=VISIT", ONSITE_START, datetime(2026, 11, 24, 18))
        ],
    )
    data = finish_notice_data([table, later], [], _prep(YOUTH))
    assert [i.schedule_item_id for i in data.schedule_items] == ["SI-a-B08-01", "SI-a-B10-01"]


def test_unit_kind_follows_supply_frame() -> None:
    region = _unit("RU-a-B03-01").model_copy(update={"unit_kind": RecruitUnitKind.REGION})
    extraction = DataExtraction(bundle_id="B03", recruit_units=[region])
    data = finish_notice_data([extraction], [], _prep(YOUTH))

    assert data.recruit_units[0].unit_kind == RecruitUnitKind.COMPLEX  # P2c의 "전체"와 같은 종류


def test_rent_split_over_sections_is_filled_into_one() -> None:
    money = _rent("RC-a-B12-01", "RU-a-B12-01").model_copy(
        update={"amount_basis_note": "금리 연 1.2~2.2%"}
    )
    term = _rent("RC-a-B14-01", "RU-a-B12-01").model_copy(
        update={
            "deposit": None,
            "value_status": ValueStatus.NOT_STATED,
            "lease_term": LeaseTerm(initial_years=2, renewals=4),
            "amount_basis_note": "재계약 4회",
        }
    )
    extraction = DataExtraction(
        bundle_id="B12", recruit_units=[_unit("RU-a-B12-01")], rent_conditions=[money, term]
    )
    data = finish_notice_data([extraction], [], _prep(YOUTH))

    [rent] = data.rent_conditions
    assert (rent.deposit, rent.value_status, rent.lease_term.initial_years) == (
        84_960_000,
        "PRESENT",
        2,
    )
    assert rent.amount_basis_note == "금리 연 1.2~2.2% / 재계약 4회"


REJECTED = "우선공급에서 탈락한 신청자는 별도의 신청절차 없이 일반공급 신청자로 전환됩니다."
SHORTFALL = "우선공급 신청이 미달된 경우 남은 물량은 해당 공급대상별 일반 공급 물량으로 전환합니다."
YOUTH_PRIORITY = _track(ApplicantType.YOUTH, SupplyClass.PRIORITY, "청년 우선공급")
ELDERLY_PRIORITY = _track(ApplicantType.ELDERLY, SupplyClass.PRIORITY, "고령자 우선공급")


def _link(label: str, *tracks: ApplyTrack, **texts):
    method = _selection("SM-a-SELECTION-01", ["RANK"], **texts)
    return finish_notice_data([], [(method, label)], _prep(*tracks))


def test_priority_transfer_links_general_track_of_same_applicant() -> None:
    data = _link(
        "YOUTH|PRIORITY|DEFAULT",
        YOUTH,
        YOUTH_PRIORITY,
        ELDERLY,
        ELDERLY_PRIORITY,
        rejected_transfer=REJECTED,
        shortfall_transfer=SHORTFALL,
    )

    [method] = data.selection_methods
    assert method.apply_track_id == YOUTH_PRIORITY.apply_track_id
    assert method.rejected_transfer_track_id == YOUTH.apply_track_id
    assert method.shortfall_transfer_track_id == YOUTH.apply_track_id


def test_transfer_without_general_supply_word_is_not_linked() -> None:
    text = "미달된 계층의 모집호수를 초과된 계층의 모집호수로 전환하여 공급할 수 있습니다."
    data = _link("YOUTH|PRIORITY|DEFAULT", YOUTH, YOUTH_PRIORITY, shortfall_transfer=text)

    [method] = data.selection_methods
    assert method.shortfall_transfer == text
    assert method.shortfall_transfer_track_id is None
    assert any("shortfall_transfer: 전환 경로를 못 찾음" in m for m in data.marks)


def test_transfer_without_same_applicant_general_track_is_not_linked() -> None:
    data = _link("YOUTH|PRIORITY|DEFAULT", YOUTH_PRIORITY, ELDERLY, rejected_transfer=REJECTED)

    [method] = data.selection_methods
    assert method.rejected_transfer_track_id is None
    assert any("rejected_transfer: 전환 경로를 못 찾음" in m for m in data.marks)


def test_transfer_with_two_general_tracks_is_not_linked() -> None:
    other = YOUTH.model_copy(update={"apply_track_id": "AT-SH1-youth-general-2"})
    data = _link("YOUTH|PRIORITY|DEFAULT", YOUTH, other, YOUTH_PRIORITY, rejected_transfer=REJECTED)

    [method] = data.selection_methods
    assert method.rejected_transfer_track_id is None


def test_general_track_transfer_text_is_not_linked_to_itself() -> None:
    data = _link("YOUTH|GENERAL|DEFAULT", YOUTH, YOUTH_PRIORITY, rejected_transfer=REJECTED)

    [method] = data.selection_methods
    assert method.apply_track_id == YOUTH.apply_track_id
    assert method.rejected_transfer_track_id is None


def _crowded_table(event: str, starts_at: date, n: int) -> ScheduleItem:
    return _schedule(f"SI-a-B01-{n:02d}", event).model_copy(
        update={"starts_at": starts_at, "evidence_clause_ids": ["C-aaaaaaaa-0007-r001"]}
    )


def test_single_row_wins_over_crowded_horizontal_table() -> None:
    """SH428: 1쪽 가로 일정표는 칸이 밀려 당첨자발표가 2.10, 절차도 행에는 1.29 16시가 있다."""
    table = [
        _crowded_table("NOTICE", date(2026, 8, 28), 1),
        _crowded_table("DOC_TARGET_ANNOUNCE", date(2026, 9, 21), 2),
        _crowded_table("WINNER_ANNOUNCE", date(2027, 2, 10), 3),
        _crowded_table("CONTRACT", date(2027, 2, 10), 4),
    ]
    procedure = _schedule("SI-a-SCH-01", "WINNER_ANNOUNCE").model_copy(
        update={
            "starts_at": datetime(2027, 1, 29, 16, 0),
            "time_qualifier": TimeQualifier.AFTER,
            "evidence_clause_ids": ["C-aaaaaaaa-0490-r001"],
        }
    )
    extraction = DataExtraction(bundle_id="B01", schedule_items=[*table, procedure])
    data = finish_notice_data([extraction], [], _prep(YOUTH))

    winner = next(s for s in data.schedule_items if s.event == "WINNER_ANNOUNCE")
    assert winner.schedule_item_id == "SI-a-SCH-01"
    assert winner.starts_at == datetime(2027, 1, 29, 16, 0)
    assert winner.time_qualifier == "AFTER"
    assert next(s for s in data.schedule_items if s.event == "CONTRACT").starts_at == date(
        2027, 2, 10
    )
    assert any("SI-a-B01-03 대신 SI-a-SCH-01를 씀" in m for m in data.marks)


def test_dated_candidate_wins_over_dateless_one_from_crowded_table() -> None:
    """평택(812): 가로 일정표의 신청 11.16이 날짜 없는 「청약 시간」 줄(TBD)에 졌다."""
    table = [
        _crowded_table("APPLY", date(2026, 11, 16), 1),
        _crowded_table("DOC_TARGET_ANNOUNCE", date(2026, 11, 23), 2),
        _crowded_table("DOC_SUBMIT", date(2026, 11, 24), 3),
    ]
    hours = _schedule("SI-a-B26-01").model_copy(
        update={
            "date_status": DateStatus.TBD,
            "starts_at": None,
            "evidence_clause_ids": ["C-aaaaaaaa-0199"],
        }
    )
    extraction = DataExtraction(bundle_id="B01", schedule_items=[*table, hours])
    data = finish_notice_data([extraction], [], _prep(YOUTH))

    apply = next(s for s in data.schedule_items if s.event == "APPLY")
    assert apply.schedule_item_id == "SI-a-B01-01"
    assert apply.starts_at == date(2026, 11, 16)
    assert any("SI-a-B26-01 대신 SI-a-B01-01를 씀" in m for m in data.marks)


def test_undecidable_dates_keep_table_row_and_leave_mark() -> None:
    sentence = _schedule("SI-a-B02-01", "WINNER_ANNOUNCE").model_copy(
        update={"starts_at": date(2027, 1, 29)}
    )
    table = _schedule("SI-a-B08-01", "WINNER_ANNOUNCE").model_copy(
        update={"starts_at": date(2027, 2, 10), "evidence_clause_ids": ["C-aaaaaaaa-0044-r005"]}
    )
    extraction = DataExtraction(bundle_id="B02", schedule_items=[sentence, table])
    data = finish_notice_data([extraction], [], _prep(YOUTH))

    [item] = data.schedule_items
    assert item.starts_at == date(2027, 2, 10)
    assert any("SI-a-B02-01 대신 SI-a-B08-01를 씀" in m for m in data.marks)


def test_same_day_candidate_gives_time_to_table_row() -> None:
    """308340: 표 행을 고르면서 16:00이 있는 후보를 버렸다. 날짜가 같으면 시각을 살린다."""
    table = _schedule("SI-a-B01-01", "WINNER_ANNOUNCE").model_copy(
        update={"starts_at": date(2027, 1, 29), "evidence_clause_ids": ["C-aaaaaaaa-0044-r005"]}
    )
    sentence = _schedule("SI-a-B46-01", "WINNER_ANNOUNCE").model_copy(
        update={
            "starts_at": datetime(2027, 1, 29, 16, 0),
            "time_qualifier": TimeQualifier.AFTER,
            "evidence_clause_ids": ["C-aaaaaaaa-0300"],
        }
    )
    extraction = DataExtraction(bundle_id="B01", schedule_items=[table, sentence])
    data = finish_notice_data([extraction], [], _prep(YOUTH))

    [item] = data.schedule_items
    assert item.schedule_item_id == "SI-a-B01-01"
    assert item.starts_at == datetime(2027, 1, 29, 16, 0)
    assert item.time_qualifier == "AFTER"
    assert item.evidence_clause_ids == ["C-aaaaaaaa-0044-r005", "C-aaaaaaaa-0300"]


def _dongho(item_id: str, label: str, event: str = "OTHER", **changes) -> ScheduleItem:
    values = {
        "source_label": label,
        "starts_at": datetime(2026, 10, 15, 10, 0),
        "ends_at": datetime(2026, 10, 15, 11, 30),
        "evidence_clause_ids": ["C-aaaaaaaa-0173"],
    }
    return _schedule(item_id, event).model_copy(update=values | changes)


def test_only_apply_like_other_schedule_becomes_apply() -> None:
    """익산(812): 동호지정 방식이라 신청 기간이 따로 없고 「동호지정 신청일」이 OTHER로 나왔다."""
    items = [
        _dongho("SI-a-B23-01", "동호지정 신청일"),
        _dongho("SI-a-B23-02", "계약일", "CONTRACT"),
    ]
    data = finish_notice_data([DataExtraction("B23", schedule_items=items)], [], _prep(YOUTH))

    apply = next(s for s in data.schedule_items if s.schedule_item_id == "SI-a-B23-01")
    assert apply.event == "APPLY"
    assert apply.natural_key == "APPLY|ALL"
    assert any("SI-a-B23-01: APPLY 일정이 없어" in m for m in data.marks)


def test_apply_like_other_schedule_stays_when_apply_exists_or_is_ambiguous() -> None:
    """APPLY가 이미 있거나, 「신청」 이름이 둘이거나, 「신청서류 준비」면 그대로 둔다."""
    cases = [
        [_dongho("SI-a-B23-01", "편의시설 설치 신청기간"), _schedule("SI-a-B01-01")],
        [_dongho("SI-a-B23-01", "동호지정 신청일"), _dongho("SI-a-B23-02", "소명 신청기간")],
        [_dongho("SI-a-B23-01", "신청서류 준비")],
    ]
    for items in cases:
        data = finish_notice_data([DataExtraction("B23", schedule_items=items)], [], _prep(YOUTH))
        others = [s for s in data.schedule_items if s.schedule_item_id.startswith("SI-a-B23")]
        assert all(s.event == "OTHER" for s in others), items


def test_same_bundle_schedules_with_different_conditions_are_both_kept() -> None:
    """익산(812): 10.15 계약일과 잔여세대 선착순 계약(10.19~11.12)이 같은 키라 하나가 버려졌다."""
    contract = _dongho("SI-a-B23-02", "계약일", "CONTRACT")
    leftover = _dongho(
        "SI-a-B23-03",
        "잔여세대 선착순 동호지정 및 계약체결",
        "CONTRACT",
        starts_at=date(2026, 10, 19),
        ends_at=date(2026, 11, 12),
        condition="10.15. 계약체결 후 잔여세대에 한함",
        evidence_clause_ids=["C-aaaaaaaa-0174"],
    )
    data = finish_notice_data(
        [DataExtraction("B23", schedule_items=[contract, leftover])], [], _prep(YOUTH)
    )

    assert [i.natural_key for i in data.schedule_items] == [
        "CONTRACT|ALL",
        "CONTRACT|ALL|잔여세대선착순동호지정및계약체결",
    ]


def test_same_bundle_schedules_with_same_condition_still_pick_one() -> None:
    """조건이 같으면 지금처럼 하나만 고른다(근거가 다른 같은 일정)."""
    first = _dongho("SI-a-B23-02", "계약일", "CONTRACT")
    second = _dongho(
        "SI-a-B23-03",
        "계약",
        "CONTRACT",
        starts_at=date(2026, 10, 19),
        ends_at=None,
        evidence_clause_ids=["C-aaaaaaaa-0174"],
    )
    data = finish_notice_data(
        [DataExtraction("B23", schedule_items=[first, second])], [], _prep(YOUTH)
    )

    assert [i.schedule_item_id for i in data.schedule_items] == ["SI-a-B23-02"]


def test_units_differing_by_spaces_or_type_list_merge() -> None:
    """863: 띄어쓰기(통영 「통영안정」·「통영 안정」)와 끝 주택형 괄호(「장수북동 (36,46,51)」)만
    다른 단위는 하나다. 먼저 나온 이름을 남기고 가리키던 객체를 옮긴다. 블록 괄호는 다른 단위다."""
    first = DataExtraction(
        bundle_id="B11",
        recruit_units=[_unit("RU-a-B11-01", name="강동리엔파크11단지")],
        supply_allocations=[_allocation("SA-a-B11-01", "RU-a-B11-01")],
        track_labels={"SA-a-B11-01": "ELDERLY|GENERAL|DEFAULT"},
    )
    second = DataExtraction(
        bundle_id="B12",
        recruit_units=[
            _unit("RU-a-B12-01", name="강동리엔파크 11단지 (29, 39A형)"),
            _unit("RU-a-B12-02", name="강동리엔파크 11단지 (A1BL)"),
        ],
        rent_conditions=[_rent("RC-a-B12-01", "RU-a-B12-01")],
        track_labels={"RC-a-B12-01": "YOUTH|GENERAL|DEFAULT"},
    )
    data = finish_notice_data([first, second], [], _prep(YOUTH, ELDERLY))

    assert [u.name for u in data.recruit_units] == [
        "강동리엔파크11단지",
        "강동리엔파크 11단지 (A1BL)",
    ]
    [rent] = data.rent_conditions
    assert rent.recruit_unit_id == data.recruit_units[0].recruit_unit_id == GANGDONG


def test_whole_unit_allocations_drop_when_over_notice_total() -> None:
    """864 SH 동작: 「전체」 줄(1·2·4)과 호별 줄(합 7)이 다른 묶음에서 겹쳐 합이 14였다.
    공고 합계(총 7세대)보다 크면 「전체」 줄을 뺀다. 빼도 합계보다 크거나 합계 이하면 그대로다."""
    from oinkoink_ai.validate.notice_data import drop_whole_unit_allocations

    def alloc(n: int, house_type: str, units: int) -> SupplyAllocation:
        return _allocation(f"SA-{n}", "RU-1", units).model_copy(update={"house_type": house_type})

    whole = [alloc(1, "전체", 1), alloc(2, "전체", 2), alloc(3, "전체", 4)]
    rooms = [alloc(n, f"{n}01호", 1) for n in range(4, 11)]

    fixed = drop_whole_unit_allocations([*whole, *rooms], [7])
    assert [a.house_type for a in fixed.supply_allocations] == [a.house_type for a in rooms]
    assert "「전체」 배정 3줄" in fixed.marks[0]
    assert len(drop_whole_unit_allocations([*whole, *rooms], [14]).supply_allocations) == 10
    assert len(drop_whole_unit_allocations([*whole, *rooms], [5]).supply_allocations) == 10
    assert len(drop_whole_unit_allocations([*whole, *rooms], []).supply_allocations) == 10


def test_built_count_units_become_waitlist_units() -> None:
    """878 예비입주자 모집: 공급 호수가 건설호수·세대수·현재 공가 호수 칸 값이면 예비 호수로 바꾼다.
    같은 값이 모집 칸에도 있거나, 예비 호수가 없으면 그대로 둔다."""
    from oinkoink_ai.validate.notice_data import align_waitlist_allocations

    texts = {
        "C-1": "주택형: 39형 | 공급호수 [건설 호수: 470 | 예비자수: 9 | 예비자 모집호수: 60]",
        "C-2": "단지: 밀양 가곡1 | 세대수: 298 | 대기중 예비자: - | 금회 모집호수 예비자: 120",
        "C-3": "공급 형별 (㎡): 31.32 | 현재 공가 호수: 12 | 금회 모집 예비자: 40",
        "C-4": "주택형: 26 | 건설호수: 30 | 모집호수: 30 | 예비자: 10",
        "C-5": "공급 형별: 26 | 건설호 수: 37 | 대기 중인 예비 자수: 5",
    }

    def alloc(n: int, units: int, waitlist: int | None) -> SupplyAllocation:
        return _allocation(f"SA-{n}", "RU-1", units).model_copy(
            update={"waitlist_units": waitlist, "evidence_clause_ids": [f"C-{n}"]}
        )

    allocations = [
        alloc(1, 470, 60),
        alloc(2, 298, 120),
        alloc(3, 12, 40),
        alloc(4, 30, 10),
        alloc(5, 37, None),
    ]

    fixed = align_waitlist_allocations(allocations, texts)

    assert [a.units for a in fixed.supply_allocations] == [60, 120, 40, 30, 37]
    assert len(fixed.marks) == 4
    assert "예비 호수가 없어 그대로 둠" in fixed.marks[-1]

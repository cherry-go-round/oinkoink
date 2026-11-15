import json
from pathlib import Path
from typing import Any

from oinkoink_ai.schema.result import ExtractionResult
from oinkoink_ai.worker.merge_split_units import merge_split_units

SAMPLE = Path(__file__).parents[1] / "fixtures" / "extraction_samples" / "jeju-youth-purchase.json"
VID = "NV-M08-1"
TRACK = "AT-M08-youth-general"
KEPT = "RU-M08-a4-1"
REMOVED = "RU-M08-dongtan-a4-1"


def _unit(unit_id: str, name: str, *, sido: str | None, sigungu: str | None) -> dict[str, Any]:
    return {
        "notice_version_id": VID,
        "recruit_group_id": "RG-M08-1",
        "recruit_unit_id": unit_id,
        "unit_kind": "COMPLEX",
        "name": name,
        "sido": sido,
        "sigungu": sigungu,
        "criteria_group": "DEFAULT",
        "natural_key": f"{name}|-",
        "evidence_clause_ids": ["C-b40127b8-0016"],
        "rule_revision": 0,
    }


def _allocation(allocation_id: str, unit_id: str, house_type: str, units: int) -> dict[str, Any]:
    return {
        "notice_version_id": VID,
        "supply_allocation_id": allocation_id,
        "recruit_unit_id": unit_id,
        "house_type": house_type,
        "apply_track_id": TRACK,
        "units": units,
        "allocation_group_id": f"AG-{house_type}",
        "evidence_clause_ids": ["C-b40127b8-0016"],
        "natural_key": f"{unit_id}|{house_type}|YOUTH",
        "rule_revision": 0,
    }


def _rent(rent_id: str, unit_id: str, unit_key: str, house_type: str) -> dict[str, Any]:
    return {
        "notice_version_id": VID,
        "rent_condition_id": rent_id,
        "attach_kind": "HOUSE_TYPE",
        "recruit_unit_id": unit_id,
        "house_type": house_type,
        "apply_track_id": TRACK,
        "applies_if_key": "ALL",
        "rent_structure": "DEPOSIT_MONTHLY",
        "deposit": 22_320_000,
        "monthly_rent": 94_860,
        "value_status": "PRESENT",
        "amount_basis_date": "2026-10-02",
        "evidence_clause_ids": ["C-b40127b8-0020"],
        "natural_key": f"{unit_key}|{house_type}|ALL",
        "rule_revision": 0,
    }


def _load(*, removed_units: int = 58, removed_name: str = "화성동탄2 A4-1블록") -> ExtractionResult:
    """동탄 모양: 같은 블록이 「A4-1블록」·「화성동탄2 A4-1블록」으로 쪼개진 결과."""
    data = json.loads(SAMPLE.read_text(encoding="utf-8"))
    data["recruit_unit"] += [
        _unit(KEPT, "A4-1블록", sido="경기도", sigungu="화성시"),
        _unit(REMOVED, removed_name, sido=None, sigungu=None),
    ]
    data["supply_allocation"] += [
        _allocation("SA-M08-t1", KEPT, "16A", 58),
        _allocation("SA-M08-t2", REMOVED, "16A", removed_units),
    ]
    data["rent_condition"] += [
        _rent("RC-M08-a4-16a", KEPT, "A4-1블록|-", "16A"),
        _rent("RC-M08-a4-44a", REMOVED, f"{removed_name}|-", "44A"),
    ]
    return ExtractionResult.model_validate(data)


def test_merges_split_unit_into_the_unit_without_place_name() -> None:
    merge = merge_split_units(_load(), revision=7)

    assert merge.marks == ["모집단위 합침: '화성동탄2 A4-1블록'의 임대조건을 'A4-1블록'로 옮김"]
    result = merge.result
    assert result is not None
    unit_ids = [u.recruit_unit_id for u in result.recruit_unit]
    assert KEPT in unit_ids and REMOVED not in unit_ids
    assert "RU-M08-jeju-si" in unit_ids
    # 임대조건은 남길 쪽으로 옮기고 natural_key 앞부분도 남길 쪽 키로 바꾼다
    moved = next(r for r in result.rent_condition if r.rent_condition_id == "RC-M08-a4-44a")
    assert moved.recruit_unit_id == KEPT
    assert moved.natural_key == "A4-1블록|-|44A|ALL"
    # 빼는 쪽 배정은 남길 쪽과 같아 지운다. 다른 모집단위 배정은 그대로다
    allocation_ids = {a.supply_allocation_id for a in result.supply_allocation}
    assert allocation_ids == {"SA-M08-jeju-si", "SA-M08-t1"}
    # 모든 행의 차수를 올린다
    assert result.notice_version[0].rule_revision == 7
    assert {r.rule_revision for r in result.rule} == {7}
    assert {r.rule_revision for r in result.rent_condition} == {7}


def test_report_counts_moved_rows() -> None:
    report = merge_split_units(_load(), revision=7).to_report()

    assert len(report["marks"]) == 1
    assert report["rent_conditions_before"] == report["rent_conditions_after"]
    assert report["units_before"] == report["units_after"] + 1
    assert report["unit_count_sum_before"] == report["unit_count_sum_after"] + 58
    # 같은 묶음은 한 번만 세므로 모집 인원은 그대로다
    assert report["recruited_units_before"] == report["recruited_units_after"]


def test_does_not_merge_when_allocations_differ() -> None:
    # 호수가 다르면 다른 물량일 수 있어 합치지 않는다
    merge = merge_split_units(_load(removed_units=30), revision=7)

    assert merge.marks == []
    assert merge.result is None


def test_does_not_merge_two_names_with_place() -> None:
    # 둘 다 지명이 있으면(「A4-1블록」 쪽이 코드뿐이 아니면) 쪼개진 것인지 알 수 없어 그대로 둔다
    data = _load().model_dump(mode="json", by_alias=True)
    for unit in data["recruit_unit"]:
        if unit["recruit_unit_id"] == KEPT:
            unit["name"] = "동탄호수 A4-1블록"
    merge = merge_split_units(ExtractionResult.model_validate(data), revision=7)

    assert merge.marks == []


def test_merges_crossed_units_into_the_allocated_unit() -> None:
    # 엇갈린 모양(782): 배정은 「완주삼례A-1」(시군구 있음), 임대조건은 「완주삼례 A-1BL」에
    data = json.loads(SAMPLE.read_text(encoding="utf-8"))
    data["recruit_unit"] += [
        {
            **_unit(KEPT, "완주삼례A-1", sido="전북특별자치도", sigungu="완주군"),
            "natural_key": "완주삼례A-1|완주군",
        },
        _unit(REMOVED, "완주삼례 A-1BL", sido=None, sigungu=None),
    ]
    data["supply_allocation"] += [_allocation("SA-M08-t1", KEPT, "21A", 10)]
    data["rent_condition"] += [_rent("RC-M08-a1-21a", REMOVED, "완주삼례 A-1BL|-", "21A")]

    merge = merge_split_units(ExtractionResult.model_validate(data), revision=7)

    assert merge.result is not None
    assert merge.marks == ["모집단위 합침: '완주삼례 A-1BL'의 임대조건을 '완주삼례A-1'로 옮김"]
    moved = next(r for r in merge.result.rent_condition if r.rent_condition_id == "RC-M08-a1-21a")
    assert (moved.recruit_unit_id, moved.natural_key) == (KEPT, "완주삼례A-1|완주군|21A|ALL")
    assert REMOVED not in {u.recruit_unit_id for u in merge.result.recruit_unit}

"""공고 단지 위치 저장·재사용(505). `-m db`는 로컬 PostgreSQL이 필요하다
(test_notice_store_db.py 머리말)."""

import json
from pathlib import Path

import psycopg
import pytest

from oinkoink_ai.collect.models import ComplexInfo
from oinkoink_ai.geo.houses import HouseAddress
from oinkoink_ai.geo.locate import ComplexLocation, LocateStatus
from oinkoink_ai.schema.codes import Agency, ValidationStatus
from oinkoink_ai.schema.models import House
from oinkoink_ai.schema.result import ExtractionResult
from oinkoink_ai.store.complex_store import (
    find_complex_location,
    has_notice_complexes,
    list_current_notice_versions,
    list_house_addresses,
    list_located_complexes,
    parse_household_count,
    save_notice_complexes,
    update_complex_nearby,
)
from oinkoink_ai.store.notice_store import save_notice_revision

SAMPLE = Path(__file__).parents[1] / "fixtures/extraction_samples/jeju-youth-purchase.json"
GURI = ComplexInfo("구리갈매 S1", "경기도 구리시 갈매동", "갈매중앙로25", "1,200", "2018년 11월")
NEARBY = {"radius_m": 1000, "categories": [{"code": "SW8", "label": "지하철역", "count": 0}]}


@pytest.mark.parametrize(
    ("value", "expected"), [("900", 900), ("1,200", 1200), ("", None), ("약 900", None)]
)
def test_parse_household_count(value: str, expected: int | None) -> None:
    assert parse_household_count(value) == expected


def _save_sample(conn: psycopg.Connection) -> str:
    result = ExtractionResult.model_validate(json.loads(SAMPLE.read_text(encoding="utf-8")))
    save_notice_revision(conn, result)
    return result.notice_version[0].notice_version_id


@pytest.mark.db
def test_save_overwrites_and_reuses_location(conn: psycopg.Connection) -> None:
    version_id = _save_sample(conn)
    located = ComplexLocation(
        LocateStatus.LOCATED, "경기도 구리시 갈매중앙로 25", "", 37.6, 127.1, NEARBY
    )

    save_notice_complexes(conn, version_id, [GURI], [ComplexLocation(LocateStatus.FAILED)])
    save_notice_complexes(conn, version_id, [GURI], [located])

    rows = conn.execute(
        "SELECT complex_order, locate_status, latitude, household_count, nearby_json"
        " FROM notice_complex"
    ).fetchall()
    assert [(r["complex_order"], r["locate_status"], r["latitude"]) for r in rows] == [
        (0, "LOCATED", 37.6)
    ]
    assert rows[0]["household_count"] == 1200 and rows[0]["nearby_json"] == NEARBY
    reused = find_complex_location(conn, "경기도 구리시 갈매동", "갈매중앙로25")
    assert reused is not None and reused.latitude == 37.6 and reused.nearby == NEARBY
    assert find_complex_location(conn, "경기도 구리시 갈매동", "") is None


@pytest.mark.db
def test_unknown_version_and_current_versions(conn: psycopg.Connection) -> None:
    with pytest.raises(LookupError):
        save_notice_complexes(conn, "NV-없음-1", [GURI], [ComplexLocation(LocateStatus.SKIPPED)])
    version_id = _save_sample(conn)
    saved = list_current_notice_versions(conn, Agency.LH)
    assert version_id in saved.values()


@pytest.mark.db
def test_list_located_and_update_nearby_only(conn: psycopg.Connection) -> None:
    version_id = _save_sample(conn)
    located = ComplexLocation(LocateStatus.LOCATED, "도로명", "", 37.6, 127.1, NEARBY)
    other = ComplexInfo("다른 단지", "주소", "", "", "")
    save_notice_complexes(
        conn, version_id, [GURI, other], [located, ComplexLocation(LocateStatus.NOT_FOUND)]
    )
    before = conn.execute(
        "SELECT located_at FROM notice_complex WHERE complex_order = 0"
    ).fetchone()

    (row,) = list_located_complexes(conn)
    assert (row.latitude, row.longitude, row.nearby) == (37.6, 127.1, NEARBY)
    assert row.road_address == "도로명"
    refreshed = {"radius_m": 1000, "categories": []}
    update_complex_nearby(conn, row.notice_complex_id, refreshed)

    after = conn.execute(
        "SELECT nearby_json, latitude, road_address, located_at FROM notice_complex"
        " WHERE complex_order = 0"
    ).fetchone()
    assert after["nearby_json"] == refreshed
    assert (after["latitude"], after["road_address"]) == (37.6, "도로명")
    assert before is not None and after["located_at"] == before["located_at"]
    with pytest.raises(LookupError):
        update_complex_nearby(conn, row.notice_complex_id + 100, refreshed)


@pytest.mark.db
def test_list_house_addresses_and_has_complexes(conn: psycopg.Connection) -> None:
    result = ExtractionResult.model_validate(json.loads(SAMPLE.read_text(encoding="utf-8")))
    version_id = result.notice_version[0].notice_version_id
    unit_id = result.recruit_unit[0].recruit_unit_id
    clause_id = result.clause[0].clause_id
    addresses = [
        ("제주시 거로길 50(화북이동) 화북씨앤", "화북씨앤"),
        ("제주시 산천단동3길 8-4", None),
    ]
    houses = [
        House(
            house_id=f"HO-506-{i}",
            notice_version_id=version_id,
            recruit_unit_id=unit_id,
            address=address,
            building_name=name,
            ho=str(101 + i),
            validation_status=ValidationStatus.PASSED,
            evidence_clause_ids=[clause_id],
            natural_key=f"{address}|-|{101 + i}",
        )
        for i, (address, name) in enumerate(addresses)
    ]
    save_notice_revision(conn, result.model_copy(update={"house": houses}))

    assert list_house_addresses(conn, version_id) == [
        HouseAddress("제주시 거로길 50(화북이동) 화북씨앤", "화북씨앤"),
        HouseAddress("제주시 산천단동3길 8-4", None),
    ]
    assert list_house_addresses(conn, "NV-없음-1") == []
    assert not has_notice_complexes(conn, version_id)

    save_notice_complexes(conn, version_id, [GURI], [ComplexLocation(LocateStatus.SKIPPED)])

    assert has_notice_complexes(conn, version_id)

"""공고 단지 위치 저장·재사용(505). `-m db`는 로컬 PostgreSQL이 필요하다
(test_notice_store_db.py 머리말)."""

import json
from dataclasses import replace
from datetime import UTC, date, datetime
from pathlib import Path

import psycopg
import pytest

from oinkoink_ai.collect.models import (
    ComplexHouseType,
    ComplexInfo,
    ComplexSchedule,
    SourceResponseKind,
)
from oinkoink_ai.geo.houses import HouseAddress
from oinkoink_ai.geo.locate import ComplexLocation, LocateStatus
from oinkoink_ai.schema.codes import Agency, DocumentKind, FileFormat, ValidationStatus
from oinkoink_ai.schema.models import Document, House
from oinkoink_ai.schema.result import ExtractionResult
from oinkoink_ai.store.complex_store import (
    RecruitUnitPlace,
    find_complex_location,
    has_notice_complexes,
    list_current_notice_versions,
    list_house_addresses,
    list_located_complexes,
    list_recruit_unit_places,
    parse_household_count,
    save_notice_complexes,
    update_complex_nearby,
    update_image_complex_names,
)
from oinkoink_ai.store.notice_store import add_notice_documents, save_notice_revision
from oinkoink_ai.store.source_response_store import save_source_responses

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


@pytest.mark.db
def test_list_recruit_unit_places_reads_any_unit_kind(conn: psycopg.Connection) -> None:
    version_id = _save_sample(conn)  # 제주 청년매입: 모집단위가 주택 묶음(HOUSE_GROUP) 하나

    assert list_recruit_unit_places(conn, version_id) == [
        RecruitUnitPlace("제주시", "제주특별자치도", "제주시")
    ]
    assert list_recruit_unit_places(conn, "NV-없음-1") == []


DONGTAN = ComplexInfo(
    "화성동탄2 A4-1블록 행복주택",
    "경기도 화성시 동탄구 동탄영천로 108-21(영천동)",
    "",
    "1640",
    "2020.08",
    source_row={"LCC_NT_NM": "화성동탄2 A4-1블록 행복주택", "DDO_AR": "16.3~44.98"},
    house_types=[
        ComplexHouseType("16A형", 16.3, 25.1, 100, 12, None, None, {"HTY_NNA": "16A형"}),
        ComplexHouseType("26A", 26.9, 40.4, 80, None, 22000000, 380000, {"HTY_NNA": "26A"}),
    ],
    schedules=[
        ComplexSchedule(
            date(2026, 11, 10),
            date(2026, 11, 12),
            "2026.11.10 10:00 ~ 2026.11.12 17:10",
            None,
            None,
            None,
            date(2026, 12, 9),
            None,
            None,
            {"SBD_LGO_NM": "화성동탄2 A4-1블록 행복주택"},
        )
    ],
)


@pytest.mark.db
def test_save_house_types_schedule_and_source_row(conn: psycopg.Connection) -> None:
    """단지 원값·단지별 일정·주택형 행을 저장하고 다시 저장하면 덮어쓴다(783)."""
    version_id = _save_sample(conn)
    skipped = ComplexLocation(LocateStatus.SKIPPED)

    save_notice_complexes(conn, version_id, [DONGTAN], [skipped])
    changed = replace(DONGTAN, house_types=[replace(DONGTAN.house_types[0], house_type="16A")])
    save_notice_complexes(conn, version_id, [changed], [skipped])

    complex_row = conn.execute("SELECT source_json, schedule_json FROM notice_complex").fetchone()
    assert complex_row["source_json"]["DDO_AR"] == "16.3~44.98"
    assert complex_row["schedule_json"][0]["application_start"] == "2026-11-10"
    assert complex_row["schedule_json"][0]["document_start"] is None
    houses = conn.execute(
        "SELECT row_order, house_type, exclusive_area, supply_household_count, deposit_amount"
        " FROM notice_complex_house_type ORDER BY row_order"
    ).fetchall()
    # 줄어든 둘째 줄은 AI 계정에 DELETE가 없어 남는다
    assert [(h["row_order"], h["house_type"]) for h in houses] == [(0, "16A"), (1, "26A")]
    assert float(houses[0]["exclusive_area"]) == 16.3 and houses[0]["supply_household_count"] == 12
    assert houses[1]["deposit_amount"] == 22000000


@pytest.mark.db
def test_save_source_responses_overwrites(conn: psycopg.Connection) -> None:
    version_id = _save_sample(conn)
    body = [{"dsSbd": [{"LCC_NT_NM": "가"}]}]

    save_source_responses(conn, version_id, {SourceResponseKind.LH_DETAIL: body})
    save_source_responses(
        conn,
        version_id,
        {SourceResponseKind.LH_DETAIL: [{}], SourceResponseKind.LH_SUPPLY: body},
    )

    rows = conn.execute(
        "SELECT source_kind, response_json FROM notice_source_response ORDER BY source_kind"
    ).fetchall()
    assert [(r["source_kind"], r["response_json"]) for r in rows] == [
        ("LH_DETAIL", [{}]),
        ("LH_SUPPLY", body),
    ]
    with pytest.raises(LookupError):
        save_source_responses(conn, "NV-없음-1", {SourceResponseKind.LH_DETAIL: body})


@pytest.mark.db
def test_update_image_complex_names(conn: psycopg.Connection) -> None:
    version_id = _save_sample(conn)
    url = "https://apply.lh.or.kr/lhapply/lhImageView2.do?fileid=1"
    image = Document(
        document_id="DOC-URL-783000000000",
        notice_version_id=version_id,
        document_kind=DocumentKind.OTHER,
        file_format=FileFormat.OTHER,
        source_label="전경사진.jpg",
        source_category_label="전경사진",
        source_url=url,
        collected_at=datetime(2026, 11, 13, tzinfo=UTC),
    )
    add_notice_documents(conn, version_id, [image])

    assert update_image_complex_names(conn, version_id, {url: "화성동탄2 A4-1블록 행복주택"}) == 1
    assert update_image_complex_names(conn, version_id, {url: "화성동탄2 A4-1블록 행복주택"}) == 0

    payload = conn.execute(
        "SELECT payload_json FROM notice_document WHERE source_url = %s", (url,)
    ).fetchone()["payload_json"]
    assert payload["complex_name"] == "화성동탄2 A4-1블록 행복주택"

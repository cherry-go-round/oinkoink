"""공고 단지 위치(`notice_complex`, 505) 읽기·저장.

단지는 기관 API의 수집 값이라 규칙 차수와 무관하다. 같은 공고 버전·순서의 행은 다시 구할 때
덮어쓴다. 같은 원문 주소의 좌표가 이미 있으면(다른 공고 버전이라도) 외부 API를 다시 부르지
않고 그 값을 쓴다. 주변 시설 종류가 늘면 좌표는 두고 시설만 고친다(520).

기관 단지가 없는 매입임대는 주택목록 주택의 건물을 단지 행으로 넣는다(506). 그래서 주택 주소도
여기서 읽는다.
"""

from __future__ import annotations

import logging
import re
from collections.abc import Sequence
from dataclasses import asdict, dataclass
from datetime import date
from typing import Any

import psycopg
from psycopg.rows import dict_row, tuple_row
from psycopg.types.json import Jsonb

from oinkoink_ai.collect.models import ComplexHouseType, ComplexInfo, ComplexSchedule
from oinkoink_ai.geo.houses import HouseAddress
from oinkoink_ai.geo.locate import ComplexLocation, LocateStatus
from oinkoink_ai.schema.codes import Agency
from oinkoink_ai.store.complex_links import build_house_type_key

logger = logging.getLogger(__name__)

_DIGITS = re.compile(r"[\d,]+")


def find_complex_location(
    conn: psycopg.Connection, address: str, detail_address: str
) -> ComplexLocation | None:
    """같은 원문 주소·상세주소로 이미 찾은 위치(가장 최근). 없으면 None."""
    with conn.cursor(row_factory=dict_row) as cur:
        cur.execute(
            """
            SELECT road_address, jibun_address, latitude, longitude, nearby_json
            FROM notice_complex
            WHERE locate_status = 'LOCATED'
              AND coalesce(source_address, '') = %s
              AND coalesce(source_detail_address, '') = %s
            ORDER BY located_at DESC
            LIMIT 1
            """,
            (address, detail_address),
        )
        row = cur.fetchone()
    if row is None:
        return None
    return ComplexLocation(
        LocateStatus.LOCATED,
        row["road_address"],
        row["jibun_address"],
        row["latitude"],
        row["longitude"],
        row["nearby_json"] or {},
    )


def save_notice_complexes(
    conn: psycopg.Connection,
    notice_version_id: str,
    complexes: Sequence[ComplexInfo],
    locations: Sequence[ComplexLocation],
) -> int:
    """공고 버전(계약 id NV-…)의 단지들을 목록 순서대로 저장하고 저장한 행 수를 돌려준다.

    없는 공고 버전이면 `LookupError`. `complexes`와 `locations`는 같은 순서·같은 길이다.
    """
    if len(complexes) != len(locations):
        raise ValueError("단지와 위치 수가 다릅니다")
    with conn.cursor(row_factory=tuple_row) as cur:
        cur.execute(
            "SELECT notice_version_id FROM notice_version WHERE source_notice_version_id = %s",
            (notice_version_id,),
        )
        found = cur.fetchone()
        if found is None:
            raise LookupError(f"공고 버전 {notice_version_id}이 없습니다")
        for order, (info, location) in enumerate(zip(complexes, locations, strict=True)):
            cur.execute(
                """
                INSERT INTO notice_complex (notice_version_id, complex_order, name,
                    source_address, source_detail_address, road_address, jibun_address,
                    latitude, longitude, household_count, move_in_month, locate_status,
                    nearby_json, source_json, schedule_json)
                VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s)
                ON CONFLICT (notice_version_id, complex_order) DO UPDATE SET
                    name = EXCLUDED.name,
                    source_address = EXCLUDED.source_address,
                    source_detail_address = EXCLUDED.source_detail_address,
                    road_address = EXCLUDED.road_address,
                    jibun_address = EXCLUDED.jibun_address,
                    latitude = EXCLUDED.latitude,
                    longitude = EXCLUDED.longitude,
                    household_count = EXCLUDED.household_count,
                    move_in_month = EXCLUDED.move_in_month,
                    locate_status = EXCLUDED.locate_status,
                    nearby_json = EXCLUDED.nearby_json,
                    source_json = EXCLUDED.source_json,
                    schedule_json = EXCLUDED.schedule_json,
                    located_at = clock_timestamp()
                RETURNING notice_complex_id
                """,
                (
                    found[0],
                    order,
                    info.name or None,
                    info.address or None,
                    info.detail_address or None,
                    location.road_address,
                    location.jibun_address,
                    location.latitude,
                    location.longitude,
                    parse_household_count(info.household_count),
                    info.move_in_month or None,
                    str(location.status),
                    Jsonb(location.nearby),
                    Jsonb(dict(info.source_row)),
                    Jsonb([_schedule_json(s) for s in info.schedules]),
                ),
            )
            saved = cur.fetchone()
            assert saved is not None
            _save_house_types(cur, saved[0], info.house_types)
    return len(complexes)


def update_image_complex_names(
    conn: psycopg.Connection, notice_version_id: str, names_by_url: dict[str, str]
) -> int:
    """이미 저장한 단지 이미지 문서 행에 단지명(`payload_json.complex_name`)을 채운다(783).

    `names_by_url`은 원문 주소(저장할 때와 같은 `redact_url` 값) → 단지명. 고친 행 수를 돌려준다.
    """
    updated = 0
    with conn.cursor() as cur:
        for url, name in names_by_url.items():
            cur.execute(
                """
                UPDATE notice_document d
                SET payload_json = d.payload_json || jsonb_build_object('complex_name', %s::text)
                FROM notice_version v
                WHERE v.notice_version_id = d.notice_version_id
                  AND v.source_notice_version_id = %s
                  AND d.source_url = %s
                  AND d.payload_json->>'complex_name' IS DISTINCT FROM %s
                """,
                (name, notice_version_id, url, name),
            )
            updated += cur.rowcount
    return updated


def _save_house_types(
    cur: psycopg.Cursor[Any], notice_complex_id: int, house_types: Sequence[ComplexHouseType]
) -> None:
    """단지의 주택형 행을 순서대로 덮어쓴다(783). AI 계정에 DELETE가 없어 줄어든 행은 남는다."""
    cur.execute(
        "SELECT count(*) FROM notice_complex_house_type WHERE notice_complex_id = %s",
        (notice_complex_id,),
    )
    existing = cur.fetchone()
    if existing is not None and existing[0] > len(house_types):
        logger.warning(
            "단지 %s 주택형이 %d줄에서 %d줄로 줄었다(남는 줄은 지우지 못함)",
            notice_complex_id,
            existing[0],
            len(house_types),
        )
    for order, house in enumerate(house_types):
        cur.execute(
            """
            INSERT INTO notice_complex_house_type (notice_complex_id, row_order, house_type,
                exclusive_area, supply_area, total_household_count, supply_household_count,
                deposit_amount, monthly_rent, source_json, house_type_key)
            VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s)
            ON CONFLICT (notice_complex_id, row_order) DO UPDATE SET
                house_type = EXCLUDED.house_type,
                exclusive_area = EXCLUDED.exclusive_area,
                supply_area = EXCLUDED.supply_area,
                total_household_count = EXCLUDED.total_household_count,
                supply_household_count = EXCLUDED.supply_household_count,
                deposit_amount = EXCLUDED.deposit_amount,
                monthly_rent = EXCLUDED.monthly_rent,
                source_json = EXCLUDED.source_json,
                house_type_key = EXCLUDED.house_type_key,
                collected_at = clock_timestamp()
            """,
            (
                notice_complex_id,
                order,
                house.house_type,
                house.exclusive_area,
                house.supply_area,
                house.total_household_count,
                house.supply_household_count,
                house.deposit_amount,
                house.monthly_rent,
                Jsonb(dict(house.source_row)),
                build_house_type_key(house.house_type),
            ),
        )


def _schedule_json(schedule: ComplexSchedule) -> dict[str, Any]:
    """`notice_complex.schedule_json` 원소. 날짜는 YYYY-MM-DD 문자열."""
    values = asdict(schedule)
    return {k: v.isoformat() if isinstance(v, date) else v for k, v in values.items()}


@dataclass(frozen=True)
class LocatedComplex:
    """좌표를 찾은 단지 행 하나. 주변 시설만 다시 구할 때 쓴다(520)."""

    notice_complex_id: int
    latitude: float
    longitude: float
    nearby: dict[str, Any]
    road_address: str | None = None  # 버스 정류장을 서울시 API로 찾을지 정한다(522)


def list_located_complexes(conn: psycopg.Connection) -> list[LocatedComplex]:
    """좌표를 찾은(`LOCATED`) 단지 행 전부. id 순서."""
    with conn.cursor(row_factory=dict_row) as cur:
        cur.execute(
            """
            SELECT notice_complex_id, latitude, longitude, nearby_json, road_address
            FROM notice_complex
            WHERE locate_status = 'LOCATED'
            ORDER BY notice_complex_id
            """
        )
        return [
            LocatedComplex(
                row["notice_complex_id"],
                row["latitude"],
                row["longitude"],
                row["nearby_json"] or {},
                row["road_address"],
            )
            for row in cur.fetchall()
        ]


def update_complex_nearby(
    conn: psycopg.Connection, notice_complex_id: int, nearby: dict[str, Any]
) -> None:
    """단지 행의 주변 시설만 바꾼다. 좌표·주소·`located_at`은 그대로 둔다."""
    with conn.cursor() as cur:
        cur.execute(
            "UPDATE notice_complex SET nearby_json = %s WHERE notice_complex_id = %s",
            (Jsonb(nearby), notice_complex_id),
        )
        if cur.rowcount != 1:
            raise LookupError(f"단지 행 {notice_complex_id}이 없습니다")


def has_notice_complexes(conn: psycopg.Connection, notice_version_id: str) -> bool:
    """공고 버전(계약 id NV-…)에 단지 행이 이미 있는지."""
    with conn.cursor(row_factory=tuple_row) as cur:
        cur.execute(
            """
            SELECT 1 FROM notice_complex c
            JOIN notice_version v ON v.notice_version_id = c.notice_version_id
            WHERE v.source_notice_version_id = %s
            LIMIT 1
            """,
            (notice_version_id,),
        )
        return cur.fetchone() is not None


def list_house_addresses(conn: psycopg.Connection, notice_version_id: str) -> list[HouseAddress]:
    """공고 버전의 주택목록 주택(`recruitment_unit.houses_json`) 주소·건물 이름(506).

    공개 차수가 없으면 가장 큰 차수를 읽는다. 모집단위 순서, 그 안의 주택 순서다.
    """
    with conn.cursor(row_factory=dict_row) as cur:
        cur.execute(
            """
            SELECT h.house->>'address' AS address, h.house->>'building_name' AS building_name
            FROM notice_version v
            JOIN recruitment_unit u ON u.notice_version_id = v.notice_version_id
            CROSS JOIN LATERAL jsonb_array_elements(coalesce(u.houses_json, '[]'::jsonb))
                WITH ORDINALITY AS h(house, house_order)
            WHERE v.source_notice_version_id = %s
              AND u.rule_revision = coalesce(v.rule_revision, (
                  SELECT max(latest.rule_revision) FROM recruitment_unit latest
                  WHERE latest.notice_version_id = v.notice_version_id))
            ORDER BY u.recruit_unit_id, h.house_order
            """,
            (notice_version_id,),
        )
        return [
            HouseAddress(row["address"], row["building_name"])
            for row in cur.fetchall()
            if row["address"]
        ]


@dataclass(frozen=True)
class RecruitUnitPlace:
    """모집단위 이름과 시도·시군구(814). 시도·시군구는 추출 칸 그대로라 없을 수 있다."""

    name: str
    sido: str | None
    sigungu: str | None


def list_recruit_unit_places(
    conn: psycopg.Connection, notice_version_id: str
) -> list[RecruitUnitPlace]:
    """공고 버전의 모집단위를 종류와 상관없이 읽는다(814, SH 단지 찾기).

    차수는 `find_floor_plan_target`처럼 그 버전에 저장한 가장 큰 차수다. 이름이 같은 모집단위는 한
    번만, 이름 순서로 돌려준다.
    """
    with conn.cursor(row_factory=dict_row) as cur:
        cur.execute(
            """
            SELECT DISTINCT u.name, u.payload_json->>'sido' AS sido,
                coalesce(u.payload_json->>'sigungu', u.payload_json->>'gu') AS sigungu
            FROM notice_version v
            JOIN recruitment_unit u ON u.notice_version_id = v.notice_version_id
            WHERE v.source_notice_version_id = %s
              AND u.rule_revision = (
                  SELECT max(latest.rule_revision) FROM recruitment_unit latest
                  WHERE latest.notice_version_id = v.notice_version_id)
            ORDER BY u.name
            """,
            (notice_version_id,),
        )
        return [
            RecruitUnitPlace(row["name"], row["sido"], row["sigungu"])
            for row in cur.fetchall()
            if row["name"]
        ]


def list_current_notice_versions(conn: psycopg.Connection, agency: Agency) -> dict[str, str]:
    """기관 게시글 id → 현재 공고 버전 계약 id. 이미 저장한 공고의 단지를 채울 때 쓴다."""
    with conn.cursor(row_factory=tuple_row) as cur:
        cur.execute(
            """
            SELECT n.original_source_notice_id, v.source_notice_version_id
            FROM notice n JOIN notice_version v ON v.notice_version_id = n.current_notice_version_id
            WHERE n.agency = %s
            """,
            (str(agency),),
        )
        return {row[0]: row[1] for row in cur.fetchall()}


def parse_household_count(value: str) -> int | None:
    """세대수 원값("900", "1,200")을 정수로. 숫자만으로 된 값이 아니면 None."""
    text = value.strip()
    if not text or _DIGITS.fullmatch(text) is None:
        return None
    return int(text.replace(",", ""))

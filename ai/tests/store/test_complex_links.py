"""모집단위·주택형을 공고 단지·공급 주택형에 잇기(784).

사례는 11/14 서버 LH 공고 60건 시제품에서 나온 실제 이름이다. `-m db`는 로컬 PostgreSQL이 필요하다
(test_notice_store_db.py 머리말).
"""

import json
from pathlib import Path

import psycopg
import pytest

from oinkoink_ai.collect.models import ComplexHouseType, ComplexInfo
from oinkoink_ai.geo.locate import ComplexLocation, LocateStatus
from oinkoink_ai.schema.models import RentCondition
from oinkoink_ai.schema.result import ExtractionResult
from oinkoink_ai.store.complex_links import (
    HouseTypeMatchMethod,
    SupplyHouseType,
    UnitMatchMethod,
    build_house_type_key,
    find_complex_index,
    find_house_type_keys,
    save_complex_links,
)
from oinkoink_ai.store.complex_store import save_notice_complexes
from oinkoink_ai.store.notice_store import save_notice_revision

PYEONGTAEK = [
    "안성아양B-4(공임리츠) B-4",
    "평택소사벌B-2(공임리츠) B2",
    "평택고덕AB-10(공임리츠) Ab-10",
    "안성아양B-6(공임리츠) B-6",
    "평택고덕국제화계획 Aab1(공임리츠) A-1",
]


@pytest.mark.parametrize(
    ("names", "unit", "expected"),
    [
        (["구리수택 행복주택", "남양주금곡 행복주택"], "구리수택", (0, UnitMatchMethod.FULL_NAME)),
        (["남양주별내 A24BL 행복주택", "구리수택"], "남양주별내 A1-2 행복주택리츠", None),
        (["강동리엔파크 11단지", "강동리엔파크 14단지"], "강동리엔파크 14단지", (1, "FULL_NAME")),
        (
            ["경산삼주봉황1차", "경산삼주봉황2차", "대구신서 A-5BL"],
            "경산삼주봉황2",
            (1, "FULL_NAME"),
        ),
        (["인제서화 고령자복지주택"], "「가」군", (0, UnitMatchMethod.ONLY_COMPLEX)),
        (PYEONGTAEK, "안성아양 B-6", (3, UnitMatchMethod.FULL_NAME)),
        (PYEONGTAEK, "고덕 A-10", (2, UnitMatchMethod.NAME_CORE)),  # A-10 ↔ AB-10
        (PYEONGTAEK, "평택고덕7 (A-10BL)", (2, UnitMatchMethod.NAME_CORE)),
        (["아양 B-4", "아양 B-6"], "B-6블록", (1, UnitMatchMethod.BLOCK_CODE)),
        (["고덕 AB-10", "고덕 B-2"], "A10", (0, UnitMatchMethod.BLOCK_CODE)),  # 글자 포함
    ],
)
def test_find_complex_index(names: list[str], unit: str, expected: tuple | None) -> None:
    assert find_complex_index(names, unit) == expected


@pytest.mark.parametrize(
    ("names", "unit"),
    [
        (["경주건천", "경주외동", "경주안강"], "잔여세대"),  # 가짜 모집단위
        (
            ["대구신서 A-5BL 국민임대", "대구신서 A-6BL 국민임대"],
            "대구신서13",
        ),  # 블록이 목록에 없음
        (["제천장락1", "제천장락1"], "제천장락1"),  # 같은 이름 둘
        ([], "구리수택"),
    ],
)
def test_find_complex_index_leaves_unclear_units(names: list[str], unit: str) -> None:
    assert find_complex_index(names, unit) is None


@pytest.mark.parametrize(
    ("house_type", "key"),
    [
        ("26(고령자)", "26"),
        ("26(청년)", "26"),
        ("16A형(대학생, 청년)", "16A"),
        ("84.9700A", "84.97A"),
        ("74.8500A", "74.85A"),
        ("31A-1형(주거약자)", "31A-1"),
        ("26A-1형[고령자(주거약자용)]", "26A-1"),
        ("21Aa/21Ab(대학생,청년,주거급여수급자)", "21AA/21AB"),
        ("16청년", "16"),
        # 대상이 괄호 없이 붙거나 괄호가 겹친 이름(11/14 서버에서 키가 비었던 28줄)
        ("16형 대학생 청년", "16"),
        ("36형 신혼부부,한부모", "36"),
        ("36A-1형(고령자(주거약자용))", "36A-1"),
        ("26B(고령자(주거약자),대학생,청년,산단근로자)", "26B"),
        ("14A,B 대학생/청년", "14A/14B"),
        ("36B/B-1/B-2 (청년, 신혼부부·한부모가족)", "36B/36B-1/36B-2"),
        ("A형", None),
    ],
)
def test_build_house_type_key(house_type: str, key: str | None) -> None:
    assert build_house_type_key(house_type) == key


def _supply(*rows: tuple[str, float | None]) -> list[SupplyHouseType]:
    return [SupplyHouseType(text, area, build_house_type_key(text)) for text, area in rows]


@pytest.mark.parametrize(
    ("house_type", "supply", "expected"),
    [
        # 신청 계층별 공급 행은 한 주택형으로 묶인다(60 화성동탄)
        (
            "26",
            _supply(("26(고령자)", 26.0), ("26(청년)", 26.0), ("36A(청년)", 36.0)),
            (["26"], HouseTypeMatchMethod.SAME_TEXT),
        ),
        # 소수가 있으면 전용면적까지 본다(61206 평택안성)
        (
            "084.9700A",
            _supply(("84.9700A", 84.97), ("84.9800A", 84.98), ("84.9700B", 84.97)),
            (["84.97A"], HouseTypeMatchMethod.SAME_KEY),
        ),
        # 글자가 한쪽에만 있으면 같은 정수가 하나뿐일 때(996, 1049)
        ("46A", _supply(("46", 46.0)), (["46"], HouseTypeMatchMethod.ONLY_NUMBER)),
        (
            "16A",
            _supply(("16(수급자,고령자)", 16.0), ("16청년", 16.0), ("36(수급자,고령자)", 36.0)),
            (["16"], HouseTypeMatchMethod.ONLY_NUMBER),
        ),
        # 원값 통째(958 동탄)
        (
            "21Aa/21Ab",
            _supply(("21Aa/21Ab(대학생,청년)", 21.0), ("21B(대학생)", 21.0)),
            (["21AA/21AB"], HouseTypeMatchMethod.SAME_TEXT),
        ),
        # 쉼표 줄임(993)
        (
            "31B,S",
            _supply(("31B", 31.0), ("31S", 31.0)),
            (["31B", "31S"], HouseTypeMatchMethod.SAME_KEY),
        ),
        # 대상이 괄호 없이 붙은 공급 이름
        (
            "26",
            _supply(("26형 주거급여수급자", 26.0), ("26형 고령자(주거약자용)", 26.0)),
            (["26"], HouseTypeMatchMethod.SAME_TEXT),
        ),
        # 공백으로 나뉜 여러 주택형
        (
            "26A 36A",
            _supply(("26A", 26.0), ("36A", 36.0)),
            (["26A", "36A"], HouseTypeMatchMethod.SAME_KEY),
        ),
    ],
)
def test_find_house_type_keys(
    house_type: str, supply: list[SupplyHouseType], expected: tuple
) -> None:
    assert find_house_type_keys(house_type, supply) == expected


@pytest.mark.parametrize(
    ("house_type", "supply"),
    [
        ("44A", _supply(("44(신혼부부·한부모)", 44.0), ("44B", 44.0))),  # 같은 정수가 둘
        ("43.90", _supply(("39.87", 39.87), ("42.93", 42.93))),  # 면적이 없음
        ("26 (A형) 대학생", _supply(("A형", None))),  # 공급 쪽 숫자 없음
    ],
)
def test_find_house_type_keys_leaves_unclear(
    house_type: str, supply: list[SupplyHouseType]
) -> None:
    assert find_house_type_keys(house_type, supply) is None


# ---- DB

SAMPLE = Path(__file__).parents[1] / "fixtures/extraction_samples/guri-namyangju-happy-housing.json"


def _rent(
    result: ExtractionResult, rent_id: str, unit_id: str | None, house_type: str
) -> RentCondition:
    version = result.notice_version[0]
    return RentCondition.model_validate(
        {
            "rent_condition_id": rent_id,
            "notice_version_id": version.notice_version_id,
            "attach_kind": "HOUSE_TYPE" if unit_id else "NOTICE",
            "recruit_unit_id": unit_id,
            "house_type": house_type,
            "applies_if_key": "ALL",
            "rent_structure": "DEPOSIT_MONTHLY",
            "deposit": 31_000_000,
            "monthly_rent": 120_000,
            "value_status": "PRESENT",
            "amount_basis_date": "2026-11-01",
            "evidence_clause_ids": [result.clause[0].clause_id],
            "natural_key": f"{unit_id or 'COMMON'}|{house_type}|ALL",
        }
    )


@pytest.mark.db
def test_save_complex_links(conn: psycopg.Connection) -> None:
    result = ExtractionResult.model_validate(json.loads(SAMPLE.read_text(encoding="utf-8")))
    guri = result.recruit_unit[0].recruit_unit_id  # 구리수택 행복주택
    result = result.model_copy(
        update={
            "rent_condition": [
                _rent(result, "RC-GN519-1", guri, "26A"),
                _rent(result, "RC-GN519-2", None, "36(청년)"),
            ]
        }
    )
    save_notice_revision(conn, result)
    version_id = result.notice_version[0].notice_version_id
    complexes = [
        ComplexInfo(
            "구리수택 행복주택",
            "경기도 구리시 수택동",
            "",
            "500",
            "2019.01",
            house_types=[
                ComplexHouseType("26A형(청년)", 26.0, 36.0, 100, 10, None, None),
                ComplexHouseType("26A형(고령자)", 26.0, 36.0, 50, 5, None, None),
            ],
        ),
        ComplexInfo(
            "남양주별내 A24BL 행복주택",
            "경기도 남양주시 별내동",
            "",
            "800",
            "2019.05",
            house_types=[ComplexHouseType("36(청년)", 36.0, 48.0, 80, 8, None, None)],
        ),
    ]
    save_notice_complexes(conn, version_id, complexes, [ComplexLocation(LocateStatus.FAILED)] * 2)

    counted = save_complex_links(conn, version_id, apply=False)
    assert (
        counted is not None
        and not conn.execute("SELECT 1 FROM recruitment_unit_complex_link").fetchall()
    )
    summary = save_complex_links(conn, version_id)
    again = save_complex_links(conn, version_id)  # 다시 돌려도 같은 행을 덮어쓴다

    assert summary is not None and again is not None
    # 별내 A1-2는 지명이 같아도 블록이 달라(A24BL) 잇지 않는다. 금곡은 기관 단지에 없다
    assert summary.units == {"FULL_NAME": 2, "UNMATCHED": 2} == again.units
    units = conn.execute(
        """SELECT u.name, c.name AS complex_name, l.match_method
           FROM recruitment_unit_complex_link l
           JOIN recruitment_unit u USING (recruit_unit_id)
           JOIN notice_complex c USING (notice_complex_id) ORDER BY u.name"""
    ).fetchall()
    assert [(u["name"], u["complex_name"]) for u in units] == [
        ("구리수택 행복주택", "구리수택 행복주택"),
        ("남양주별내 A24BL 행복주택", "남양주별내 A24BL 행복주택"),
    ]
    links = conn.execute(
        """SELECT r.payload_json->>'house_type' AS house_type, c.name, l.house_type_key
           FROM house_type_complex_link l
           JOIN rental_terms r USING (rent_condition_id)
           JOIN notice_complex c USING (notice_complex_id) ORDER BY 1"""
    ).fetchall()
    assert [(row["house_type"], row["name"], row["house_type_key"]) for row in links] == [
        ("26A", "구리수택 행복주택", "26A"),
        ("36(청년)", "남양주별내 A24BL 행복주택", "36"),
    ]
    keys = conn.execute(
        "SELECT house_type_key FROM notice_complex_house_type ORDER BY 1"
    ).fetchall()
    assert [row["house_type_key"] for row in keys] == ["26A", "26A", "36"]

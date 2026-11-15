"""모집단위·주택형을 공고 단지·공급 주택형에 잇기(784).

사례는 11/14 서버 LH 공고 60건 시제품에서 나온 실제 이름이다. `-m db`는 로컬 PostgreSQL이 필요하다
(test_notice_store_db.py 머리말).
"""

import json
from datetime import datetime
from pathlib import Path

import psycopg
import pytest

from oinkoink_ai.collect.models import ComplexHouseType, ComplexInfo
from oinkoink_ai.geo.locate import ComplexLocation, LocateStatus
from oinkoink_ai.schema.codes import DocumentKind, FileFormat
from oinkoink_ai.schema.models import Document, RentCondition
from oinkoink_ai.schema.result import ExtractionResult
from oinkoink_ai.store.complex_links import (
    HouseTypeMatchMethod,
    SupplyHouseType,
    UnitMatchMethod,
    build_house_type_key,
    find_complex_index,
    find_house_type_keys,
    save_complex_links,
    save_floor_plan_keys,
)
from oinkoink_ai.store.complex_store import save_notice_complexes
from oinkoink_ai.store.notice_store import add_notice_documents, save_notice_revision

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
        # 복층 범위 표기는 일반형 「44A」와 다른 주택형이다(958 동탄 A4-1, 799)
        ("44A-S~44R-S형(청년, 신혼부부.한부모가족)", "44A-S~44R-S"),
        ("44A-S~44R-S (복층)", "44A-S~44R-S"),
        ("23A-S~ 23C-S", "23A-S~23C-S"),
        ("38A-S~38F -S(복층)", "38A-S~38F-S"),
        ("44A", "44A"),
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
        # 띄어 쓴 범위 표기도 공급 범위 주택형에 잇는다(958 임대조건)
        (
            "23A-S~ 23C-S",
            _supply(("23A-S~23C-S형(청년)", 23.0), ("23A", 23.0)),
            (["23A-S~23C-S"], HouseTypeMatchMethod.SAME_TEXT),
        ),
        (
            "44A",
            _supply(("44A-S~44R-S형(청년)", 44.0), ("44A(청년)", 44.0)),
            (["44A"], HouseTypeMatchMethod.SAME_TEXT),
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
        (
            "39.85~39.87",
            _supply(("39.85", 39.85), ("39.87", 39.87)),
        ),  # 범위는 한 타입에 붙이지 않음
        ("44A-S~44R-S", _supply(("44A", 44.0))),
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


def _plan(version_id: str, document_id: str, house_type: str, complex_name: str | None) -> Document:
    return Document(
        document_id=document_id,
        notice_version_id=version_id,
        document_kind=DocumentKind.OTHER,
        file_format=FileFormat.OTHER,
        source_label=f"{house_type}.jpg",
        source_category_label="평면도",
        source_url=f"https://lh.example/{document_id}.jpg",
        house_type=house_type,
        complex_name=complex_name,
        collected_at=datetime(2026, 11, 10, 9, 0),
    )


def _plan_keys(conn: psycopg.Connection) -> dict[str, str | None]:
    rows = conn.execute(
        "SELECT source_document_id, payload_json->>'house_type_key' AS key FROM notice_document"
        " WHERE payload_json->>'source_category_label' = '평면도'"
    ).fetchall()
    return {row["source_document_id"]: row["key"] for row in rows}


@pytest.mark.db
def test_save_complex_links_rewrites_keys_and_fills_floor_plans(conn: psycopg.Connection) -> None:
    result = ExtractionResult.model_validate(json.loads(SAMPLE.read_text(encoding="utf-8")))
    save_notice_revision(conn, result)
    version_id = result.notice_version[0].notice_version_id
    guri = ComplexInfo(
        "구리수택 행복주택",
        "경기도 구리시 수택동",
        "",
        "500",
        "2019.01",
        house_types=[
            ComplexHouseType("44A-S~44R-S형(청년)", 44.0, 60.0, 10, 1, None, None),
            ComplexHouseType("44A형(청년)", 44.0, 60.0, 10, 1, None, None),
            ComplexHouseType("16형(수급자,고령자)", 16.0, 24.0, 10, 1, None, None),
        ],
    )
    byeollae = ComplexInfo(
        "남양주별내 A24BL 행복주택",
        "경기도 남양주시 별내동",
        "",
        "800",
        "2019.05",
        house_types=[ComplexHouseType("16A형(청년)", 16.0, 24.0, 10, 1, None, None)],
    )
    located = [ComplexLocation(LocateStatus.FAILED)] * 2
    save_notice_complexes(conn, version_id, [guri, byeollae], located)
    # 784 규칙으로 저장된 키(범위 표기를 「44A」로 잘랐다)
    conn.execute(
        "UPDATE notice_complex_house_type SET house_type_key = '44A'"
        " WHERE house_type LIKE '44A-S%%'"
    )
    add_notice_documents(
        conn,
        version_id,
        [
            _plan(version_id, "DOC-plan-1", "44A-S~44R-S형(청년)", "구리수택 행복주택"),
            _plan(version_id, "DOC-plan-2", "16A", "구리수택 행복주택"),  # 단지 안 정수 하나
            _plan(version_id, "DOC-plan-3", "16A", None),  # 단지를 모르면 더 강한 규칙(별내 16A)
            _plan(version_id, "DOC-plan-5", "16B", None),  # 두 단지에서 정수만 같아 키가 갈림
            _plan(version_id, "DOC-plan-4", "44A", None),  # 키가 하나로 같음
        ],
    )

    counted = save_complex_links(conn, version_id, apply=False)
    assert counted is not None and counted.keys_filled == 1
    assert counted.floor_plans == {"KEYED": 4, "UNMATCHED": 1}
    assert set(_plan_keys(conn).values()) == {None}  # 세기만 하면 쓰지 않는다

    summary = save_complex_links(conn, version_id)
    assert summary is not None and summary.keys_filled == 1
    supply_keys = conn.execute(
        "SELECT house_type, house_type_key FROM notice_complex_house_type ORDER BY row_order"
    ).fetchall()
    assert {row["house_type"]: row["house_type_key"] for row in supply_keys}[
        "44A-S~44R-S형(청년)"
    ] == "44A-S~44R-S"
    assert _plan_keys(conn) == {
        "DOC-plan-1": "44A-S~44R-S",
        "DOC-plan-2": "16",
        "DOC-plan-3": "16A",
        "DOC-plan-4": "44A",
        "DOC-plan-5": None,
    }

    # 키가 바뀌지 않았으면 다시 쓰지 않는다. 못 맞추게 된 평면도는 키를 지운다
    again = save_floor_plan_keys(conn, version_id)
    assert again is not None and again.floor_plan_keys == []
    conn.execute(
        'UPDATE notice_document SET payload_json = payload_json || \'{"house_type": "99"}\''
        " WHERE source_document_id = 'DOC-plan-4'"
    )
    cleared = save_floor_plan_keys(conn, version_id)
    assert cleared is not None and len(cleared.floor_plan_keys) == 1
    assert _plan_keys(conn)["DOC-plan-4"] is None


JEJU = Path(__file__).parents[1] / "fixtures/extraction_samples/jeju-youth-purchase.json"


def _save_as(conn: psycopg.Connection, sample: Path, agency: str) -> tuple[str, ExtractionResult]:
    result = ExtractionResult.model_validate(json.loads(sample.read_text(encoding="utf-8")))
    save_notice_revision(conn, result)
    version_id = result.notice_version[0].notice_version_id
    conn.execute(
        "UPDATE notice SET agency = %s WHERE notice_id = (SELECT notice_id FROM notice_version"
        " WHERE source_notice_version_id = %s)",
        (agency, version_id),
    )
    return version_id, result


def _unit_links(conn: psycopg.Connection) -> list[tuple[str, str]]:
    rows = conn.execute(
        """SELECT u.name, c.name AS complex_name FROM recruitment_unit_complex_link l
           JOIN recruitment_unit u USING (recruit_unit_id)
           JOIN notice_complex c USING (notice_complex_id) ORDER BY u.name"""
    ).fetchall()
    return [(row["name"], row["complex_name"]) for row in rows]


@pytest.mark.db
def test_save_complex_links_sh_links_house_group_units_only(conn: psycopg.Connection) -> None:
    """SH는 모집단위(주택 묶음 포함)만 단지에 잇는다. 주택형·평면도 키는 건드리지 않는다(814)."""
    version_id, _ = _save_as(conn, JEJU, "SH")  # 모집단위 「제주시」(HOUSE_GROUP)
    complexes = [
        ComplexInfo("제주시", "제주특별자치도 제주시 거로길 50", "", "", ""),
        ComplexInfo("서귀포시", "제주특별자치도 서귀포시 중앙로 1", "", "", ""),
    ]
    save_notice_complexes(conn, version_id, complexes, [ComplexLocation(LocateStatus.FAILED)] * 2)
    add_notice_documents(conn, version_id, [_plan(version_id, "DOC-plan-sh", "26", "제주시")])

    summary = save_complex_links(conn, version_id)

    assert summary is not None
    assert summary.units == {"FULL_NAME": 1}
    assert summary.house_types == {} and summary.house_type_links == []
    assert summary.floor_plans == {} and summary.floor_plan_keys == []
    assert _unit_links(conn) == [("제주시", "제주시")]
    assert not conn.execute("SELECT 1 FROM house_type_complex_link").fetchall()
    assert _plan_keys(conn) == {"DOC-plan-sh": None}
    assert save_floor_plan_keys(conn, version_id) is None  # 평면도 키는 LH만


@pytest.mark.db
def test_save_complex_links_gh_links_units(conn: psycopg.Connection) -> None:
    """GH도 모집단위를 단지에 잇는다(814). 공급 주택형이 없어 주택형 연결은 없다."""
    version_id, _ = _save_as(conn, SAMPLE, "GH")
    complexes = [
        ComplexInfo("구리수택 행복주택", "경기도 구리시 수택동", "", "", ""),
        ComplexInfo("남양주별내 A24BL 행복주택", "경기도 남양주시 별내동", "", "", ""),
    ]
    save_notice_complexes(conn, version_id, complexes, [ComplexLocation(LocateStatus.FAILED)] * 2)

    summary = save_complex_links(conn, version_id)

    assert summary is not None
    assert summary.units == {"FULL_NAME": 2, "UNMATCHED": 2}
    assert summary.house_type_links == []
    assert _unit_links(conn) == [
        ("구리수택 행복주택", "구리수택 행복주택"),
        ("남양주별내 A24BL 행복주택", "남양주별내 A24BL 행복주택"),
    ]

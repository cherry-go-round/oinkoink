"""매입임대 주택 → 지도용 건물(506). 주소는 506 표본(부산·SH·제주·청주)의 실제 표기다."""

import pytest

from oinkoink_ai.collect.models import ComplexInfo
from oinkoink_ai.geo.houses import (
    HouseAddress,
    build_house_complexes,
    find_road_address_in_name,
    split_building_address,
)


@pytest.mark.parametrize(
    ("address", "road", "rest"),
    [
        (
            "부산광역시 수영구 연수로392번가길 17-1, 6통 4반 (광안동)",
            "부산광역시 수영구 연수로392번가길 17-1",
            "6통 4반 (광안동)",
        ),
        (
            "서울특별시 강동구 아리수로64길 8 현도빌리지6(고덕동 627)",
            "서울특별시 강동구 아리수로64길 8",
            "현도빌리지6(고덕동 627)",
        ),
        ("제주시 거로길 50(화북이동) 화북씨앤", "제주시 거로길 50", "(화북이동) 화북씨앤"),
        (
            "충청북도 청주시 흥덕구 직지대로653번길 90(봉명동)",
            "충청북도 청주시 흥덕구 직지대로653번길 90",
            "(봉명동)",
        ),
        ("서울특별시 종로구 종로 1", "서울특별시 종로구 종로 1", ""),
        (  # GH 소재지(507): 지번 뒤 건물 이름
            "경기도 화성시 병점구 진안동 938 화성진안1 행복주택 1동",
            "경기도 화성시 병점구 진안동 938",
            "화성진안1 행복주택 1동",
        ),
        ("경기도 양평군 양평읍 공흥리 441-22", "경기도 양평군 양평읍 공흥리 441-22", ""),
        (
            "서울특별시 강서구 공항대로75길 47 현대그린빌 (염창동 263-11)",
            "서울특별시 강서구 공항대로75길 47",
            "현대그린빌 (염창동 263-11)",
        ),
        ("강원특별자치도 강릉시 교동  123-4", "강원특별자치도 강릉시 교동 123-4", ""),  # 지번
        ("", "", ""),
    ],
)
def test_split_building_address(address: str, road: str, rest: str) -> None:
    assert split_building_address(address) == (road, rest)


def test_build_house_complexes_groups_by_building() -> None:
    houses = [
        HouseAddress("서울특별시 성동구 고산자로17길 9, S-하우스 A동 (마장동 564-16)", None),
        HouseAddress("서울특별시 성동구 고산자로17길 9, S-하우스 A동 (마장동 564-16)", "S-하우스"),
        HouseAddress("서울특별시 성동구 고산자로17길 9-1, S-하우스 B동 (마장동 564-7)", None),
        HouseAddress("  ", "이름만"),
    ]

    assert build_house_complexes(houses) == [
        ComplexInfo("S-하우스", "서울특별시 성동구 고산자로17길 9", "", "", ""),
        ComplexInfo("", "서울특별시 성동구 고산자로17길 9-1", "", "", ""),
    ]


@pytest.mark.parametrize(
    ("name", "road"),
    [  # SH 수요자맞춤형 모집단위 이름(814)
        ("구로구 도전숙 (경인로 70)", "경인로 70"),
        ("인수봉로 72길 15-18 해피하우스", "인수봉로 72길 15-18"),
        ("삼양로 123길 40-8 해피하우스 402호", "삼양로 123길 40-8"),
        ("삼양로 123길 40-12 해피하우스 302호", "삼양로 123길 40-12"),
        ("고산자로17길 9 S-하우스", "고산자로17길 9"),
        ("정릉 희망하우징", None),
        ("강동리엔파크 11단지", None),
        ("가양동 1457-1 모듈러 행복주택", None),  # 지번은 쓰지 않는다
        ("두산위브더 프레스티지 (개봉동 199-4)", None),
        ("", None),
    ],
)
def test_find_road_address_in_name(name: str, road: str | None) -> None:
    assert find_road_address_in_name(name) == road

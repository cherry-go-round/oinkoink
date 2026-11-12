"""매입임대 주택 → 지도용 건물(506). 주소는 506 표본(부산·SH·제주·청주)의 실제 표기다."""

import pytest

from oinkoink_ai.collect.models import ComplexInfo
from oinkoink_ai.geo.houses import HouseAddress, build_house_complexes, split_building_address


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

"""매입임대 주택목록의 주택 → 지도용 건물(506).

매입임대는 기관 API에 단지(`dsSbd`)가 없다. 주택목록에서 읽은 주택(285)의 주소를 건물 단위로
묶어 단지처럼 `notice_complex`에 넣으면 공고 상세 지도(A28)·주변 시설을 그대로 쓴다.

- 주소는 「도로명+건물번호」까지만 쓴다. 뒤에 붙는 통·반·건물 이름·괄호(「연수로392번가길
  17-1, 6통 4반 (광안동)」, 「아리수로64길 8 현도빌리지6(고덕동 627)」)가 있으면 도로명주소
  검색이 표준 주소를 못 찾는다(506 표본 70곳 중 16곳). 도로명이 없는 주소는 그대로 둔다.
- 같은 건물의 여러 호는 한 곳이다. 이름은 주택목록의 건물 이름(SH `주택명`)이 있으면 쓴다.
- 세대수·입주 예정월은 비운다. 주택목록의 호 수는 건물 세대수가 아니다.
"""

from __future__ import annotations

import re
from collections.abc import Sequence
from dataclasses import dataclass

from oinkoink_ai.collect.models import ComplexInfo

_SPACES = re.compile(r"\s+")
# 도로명(…로·…길, 「연수로392번가길」처럼 숫자가 낀 이름 포함) + 건물번호(「17-1」)까지
_ROAD_NUMBER = re.compile(r"^(.*?\S*(?:로|길)\s*\d+(?:-\d+)?)(?=[\s,(]|$)")


@dataclass(frozen=True)
class HouseAddress:
    """주택목록 주택 한 채의 주소와 건물 이름(없으면 None)."""

    address: str
    building_name: str | None = None


def split_building_address(address: str) -> tuple[str, str]:
    """주소 → (도로명+건물번호, 나머지). 도로명을 못 찾으면 (주소 전체, "")."""
    text = _SPACES.sub(" ", address).strip()
    match = _ROAD_NUMBER.match(text)
    if match is None:
        return text, ""
    return match.group(1).strip(), text[match.end() :].strip(" ,")


def build_house_complexes(houses: Sequence[HouseAddress]) -> list[ComplexInfo]:
    """주택들을 건물(도로명+건물번호)로 묶어 처음 나온 순서대로 단지 정보를 만든다."""
    names: dict[str, str] = {}
    for house in houses:
        road, _ = split_building_address(house.address or "")
        if not road:
            continue
        name = _SPACES.sub(" ", house.building_name or "").strip()
        if not names.get(road):
            names[road] = name
    return [ComplexInfo(name, road, "", "", "") for road, name in names.items()]

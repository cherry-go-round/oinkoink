"""매입임대 주택목록의 주택 → 지도용 건물(506).

매입임대는 기관 API에 단지(`dsSbd`)가 없다. 주택목록에서 읽은 주택(285)의 주소를 건물 단위로
묶어 단지처럼 `notice_complex`에 넣으면 공고 상세 지도(A28)·주변 시설을 그대로 쓴다.

- 주소는 「도로명+건물번호」 또는 「동·리·가+번지」까지만 쓴다. 뒤에 붙는 통·반·건물 이름·괄호
  (「연수로392번가길 17-1, 6통 4반 (광안동)」, 「진안동 938 화성진안1 행복주택 1동」)가 있으면
  도로명주소 검색이 표준 주소를 못 찾는다(506 표본 70곳 중 16곳, 507 GH 26곳 중 15곳). 둘 다
  있으면 먼저 끝나는 쪽을 쓰고, 둘 다 없으면 그대로 둔다.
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
# 지번: 동·리·가(「양평동6가」) + 번지(「산 12-3」 포함)까지(507 GH 소재지)
_LOT_NUMBER = re.compile(r"^(.*?\S(?:동|리|가)\d*\s+(?:산\s*)?\d+(?:-\d+)?)(?=[\s,(]|$)")
# 모집단위 이름 속 도로명주소(814): 「경인로 70」, 「인수봉로 72길 15-18」, 「고산자로17길 9」.
# 앞은 이름 시작·공백·괄호이고, 건물번호 뒤는 공백·쉼표·괄호·끝이다
_ROAD_IN_NAME = re.compile(
    r"(?:^|(?<=[\s(]))([가-힣A-Za-z0-9]*[가-힣](?:로|길)(?:\s*\d+(?:번?[가나]?길))?\s*\d+(?:-\d+)?)"
    r"(?=[\s,()]|$)"
)
_PARENS = re.compile(r"\(([^()]*)\)")


@dataclass(frozen=True)
class HouseAddress:
    """주택목록 주택 한 채의 주소와 건물 이름(없으면 None)."""

    address: str
    building_name: str | None = None


def split_building_address(address: str) -> tuple[str, str]:
    """주소 → (도로명+건물번호 또는 지번까지, 나머지). 둘 다 못 찾으면 (주소 전체, "")."""
    text = _SPACES.sub(" ", address).strip()
    matches = [m for m in (_ROAD_NUMBER.match(text), _LOT_NUMBER.match(text)) if m is not None]
    if not matches:
        return text, ""
    match = min(matches, key=lambda m: m.end())
    return match.group(1).strip(), text[match.end() :].strip(" ,")


def find_road_address_in_name(name: str) -> str | None:
    """모집단위 이름 속 도로명 + 건물번호(814). 괄호 안을 먼저 본다. 지번·주소 없는 이름은 None.

    SH 수요자맞춤형 공고는 모집단위 이름이 주소다(「구로구 도전숙 (경인로 70)」, 「인수봉로 72길
    15-18 해피하우스」). 시·도·구는 붙이지 않는다.
    """
    text = _SPACES.sub(" ", name).strip()
    for part in [*_PARENS.findall(text), text]:
        match = _ROAD_IN_NAME.search(part.strip())
        if match:
            return match.group(1)
    return None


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

"""전년도 도시근로자 가구원수별 가구당 월평균소득(100%)과 비율 금액 계산(648).

공고는 「2025년(도) 도시근로자 가구원수별 가구당 월평균소득」의 70·80·90%처럼 비율로
소득 기준을 정한다.
금액을 일부만 싣는 공고(LH 김제하동 국민임대: 3인 이상 80·90% 없음)도 있어, 100% 금액을 여기에 두고
비율 금액을 계산한다. 금액은 100% × 비율을 원 단위 반올림한 값이다. 2025년도 값으로 인천논현2 공고의
70·80·90%(1~8인)와 LH 청약플러스의 110·120% 금액 40개가 모두 맞는다(내림·올림은 어긋남).

해마다 새 연도를 더할 때는 공식 표(LH 청약플러스·마이홈 입주자격 안내)를 옮기고, 그 연도 자료를 쓰는
공고 금액 몇 개와 반올림 값이 맞는지 시험(`tests/reference/test_urban_income.py`)에 더한다.
"""

from __future__ import annotations

import re
from collections.abc import Mapping, Sequence
from decimal import ROUND_HALF_UP, Decimal
from typing import Any

# 자료 연도 → 가구원수 → 100% 금액(원).
# 2025년도: LH 청약플러스 행복주택 입주자격 안내(2026-11-11 확인)
URBAN_INCOME_100: dict[int, dict[int, int]] = {
    2025: {
        1: 3813363,
        2: 5866270,
        3: 8168429,
        4: 8802202,
        5: 9326985,
        6: 9906263,
        7: 10485541,
        8: 11064819,
    },
}
_YEAR = re.compile(r"(20\d{2})\s*년\s*도?\s*(?:\(?\s*전년도\s*\)?\s*)?도시\s*근로자")
_HOUSEHOLD_AXES = ("household_size", "가구원수", "가구원 수")


def find_urban_income(year: int, household_size: int, percent: float) -> int | None:
    """그 연도·가구원수의 비율 금액(원 단위 반올림). 자료가 없으면 None."""
    base = URBAN_INCOME_100.get(year, {}).get(household_size)
    if base is None:
        return None
    amount = Decimal(base) * Decimal(str(percent)) / Decimal(100)
    return int(amount.quantize(Decimal(1), rounding=ROUND_HALF_UP))


def list_reference_amounts(year: int) -> frozenset[int]:
    """그 연도의 가구원수별 정수 비율(1~300%) 금액 전부. 공고 밖 표 칸의 근거 검사에 쓴다."""
    return frozenset(
        amount
        for size in URBAN_INCOME_100.get(year, {})
        for percent in range(1, 301)
        if (amount := find_urban_income(year, size, percent)) is not None
    )


def find_data_year(text: str) -> int | None:
    """본문의 「YYYY년(도) 도시근로자」 자료 연도. 없거나 서로 다른 연도가 둘 이상이면 None."""
    years = {int(m.group(1)) for m in _YEAR.finditer(text)}
    return years.pop() if len(years) == 1 else None


def fill_percent_cells(
    axes: Sequence[Mapping[str, Any]], cells: Mapping[str, Any], text: str
) -> dict[str, int] | None:
    """비율(%) 칸을 금액으로 바꾼다. 가구원수 축·자료 연도·금액 중 하나라도 못 찾으면 None."""
    names = [str(axis["name"]) for axis in axes]
    index = next((i for i, n in enumerate(names) if _is_household_axis(n)), None)
    year = find_data_year(text)
    if index is None or year is None:
        return None
    filled: dict[str, int] = {}
    for key, value in cells.items():
        size = _as_int(key.split("|")[index])
        if size is None or isinstance(value, bool) or not isinstance(value, int | float):
            return None
        amount = find_urban_income(year, size, value)
        if amount is None:
            return None
        filled[key] = amount
    return filled


def _is_household_axis(name: str) -> bool:
    return name in _HOUSEHOLD_AXES or "household" in name.lower() or "가구원" in name


def _as_int(text: str) -> int | None:
    try:
        number = float(text)
    except ValueError:
        return None
    return int(number) if number.is_integer() else None

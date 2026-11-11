"""도시근로자 월평균소득 100%와 비율 금액(648). 공고·LH 안내 금액과 원 단위 반올림이 맞는지."""

import pytest

from oinkoink_ai.reference.urban_income import fill_percent_cells, find_data_year, find_urban_income

# 인천논현2 국민임대 공고(2025년 자료) 70·80·90%, LH 청약플러스 110·120%
PUBLISHED = {
    1: {70: 2669354, 80: 3050690, 90: 3432027, 110: 4194699, 120: 4576036},
    2: {70: 4106389, 80: 4693016, 90: 5279643, 110: 6452897, 120: 7039524},
    3: {70: 5717900, 80: 6534743, 90: 7351586, 110: 8985272, 120: 9802115},
    4: {70: 6161541, 80: 7041762, 90: 7921982, 110: 9682422, 120: 10562642},
    5: {70: 6528890, 80: 7461588, 90: 8394287, 110: 10259684, 120: 11192382},
    6: {70: 6934384, 80: 7925010, 90: 8915637, 110: 10896889, 120: 11887516},
    7: {70: 7339879, 80: 8388433, 90: 9436987, 110: 11534095, 120: 12582649},
    8: {70: 7745373, 80: 8851855, 90: 9958337, 110: 12171301, 120: 13277783},
}


@pytest.mark.parametrize(
    ("size", "percent", "amount"),
    [(s, p, a) for s, row in PUBLISHED.items() for p, a in row.items()],
)
def test_percent_amounts_match_published(size: int, percent: int, amount: int) -> None:
    assert find_urban_income(2025, size, percent) == amount


def test_unknown_year_or_size_is_none() -> None:
    assert find_urban_income(2019, 3, 70) is None
    assert find_urban_income(2025, 9, 70) is None


def test_data_year_from_notice_text() -> None:
    assert find_data_year("2025년 도시근로자 가구원수별 가구당 월평균 소득(원)") == 2025
    assert find_data_year("2025년도 도시근로자 가구원수별 가구당 월평균소득") == 2025
    assert find_data_year("소득 기준표") is None
    assert (
        find_data_year("2024년 도시근로자 … 2025년 도시근로자") is None
    )  # 연도가 둘이면 고르지 않음


def test_fill_percent_cells_by_household_axis() -> None:
    """김제: 3인 + 기준일 이후 1명 → 80%."""
    axes = [{"name": "가구원수", "values": [1, 3]}, {"name": "birth_count", "values": [0, 1]}]
    cells = {"1|0": 90, "3|0": 70, "3|1": 80}

    filled = fill_percent_cells(axes, cells, "2025년 도시근로자 가구원수별 가구당 월평균 소득")

    assert filled == {"1|0": 3432027, "3|0": 5717900, "3|1": 6534743}
    assert fill_percent_cells(axes, cells, "도시근로자 월평균소득") is None  # 연도 없음
    assert (
        fill_percent_cells([{"name": "ratio", "values": [70]}], {"70": 70}, "2025년 도시근로자")
        is None
    )

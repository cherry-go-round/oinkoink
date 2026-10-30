"""숫자·날짜 대조: 단위 환산(154 사례), 표 머리글 단위, 날짜 표기."""

import pytest

from oinkoink_ai.validate.numbers import (
    is_date_like,
    is_iso_date,
    list_const_numbers,
    list_const_strings,
    list_source_dates,
    list_source_month_days,
    list_source_numbers,
)


def _numbers(make_clause, text: str, clause_id: str = "C-aaaaaaaa-0001") -> set[float]:
    return list_source_numbers([make_clause(clause_id, text, ["■ 자격"])])


def test_header_unit_in_table_row_allows_only_converted_value(make_clause) -> None:
    # 154: 181,600(천원) → 181,600,000 통과, 181,600·18,160,000 검출
    values = _numbers(make_clause, "구분: 1인 | 총자산(천원): 181,600", "C-aaaaaaaa-0001-r001")

    assert 181_600_000 in values
    assert 181_600 not in values
    assert 18_160_000 not in values


def test_header_unit_in_markdown_table(make_clause) -> None:
    text = "| 구분 | 총자산(천원) |\n| --- | --- |\n| 1인 | 181,600 |"
    values = _numbers(make_clause, text)

    assert 181_600_000 in values
    assert 181_600 not in values


@pytest.mark.parametrize(
    ("text", "expected"),
    [
        ("자동차 4,542만원 이하", 45_420_000),
        ("총자산 3.45억원 이하", 345_000_000),
        ("소득 100% 이하", 100),
        ("(1인) 4,576,036원", 4_576_036),
    ],
)
def test_unit_right_after_number(make_clause, text, expected) -> None:
    assert expected in _numbers(make_clause, text)


def test_loose_unit_in_text_allows_conversion(make_clause) -> None:
    values = _numbers(make_clause, "※ 단위: 천원. 총자산 181,600 이하")

    assert 181_600_000 in values


def test_dates_in_four_formats(make_clause) -> None:
    text = "1986.10.03. ~ 2007-10-02, 2026. 9. 1., 2026년 10월 29일"
    dates = list_source_dates([make_clause("C-aaaaaaaa-0001", text, ["■ 자격"])])

    assert dates == {"1986-10-03", "2007-10-02", "2026-09-01", "2026-10-29"}


def test_consts_from_condition_tree() -> None:
    tree = {
        "all": [
            {"cmp": "<=", "left": {"user": "car_value"}, "right": {"const": 45420000}},
            {"cmp": "==", "left": {"user": "is_married"}, "right": {"const": False}},
            {"between": {"user": "birth_date"}, "min": {"const": "1986-10-03"}},
        ]
    }

    assert list_const_numbers(tree) == [45420000]
    assert list_const_strings(tree) == ["1986-10-03"]


def test_date_format_helpers() -> None:
    assert is_iso_date("2007-10-02")
    assert not is_iso_date("2007-02-30")
    assert is_date_like("2007.10.02") and not is_iso_date("2007.10.02")
    assert not is_date_like("UNIVERSITY")


def test_month_days_read_dates_without_year(make_clause) -> None:
    clause = make_clause(
        "C-aaaaaaaa-0001",
        "청약신청 10.14(수) ~ 10.15(목), 발표 ‘26. 12. 14. 이후, 9월 21일",
        ["■ 일정"],
    )

    found = list_source_month_days([clause])
    assert {(10, 14), (10, 15), (12, 14), (9, 21)} <= found

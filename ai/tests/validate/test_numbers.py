"""숫자·날짜 대조: 단위 환산(154 사례), 표 머리글 단위, 날짜 표기."""

import pytest

from oinkoink_ai.validate.numbers import (
    find_unit_note,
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


@pytest.mark.parametrize(
    ("text", "expected"),
    [
        ("총 자산기준 2억4천5백만원 이하", 245_000_000),  # 643 SH 구로구 도전숙
        ("2억 4천5백만 원", 245_000_000),
        ("1억5천만원", 150_000_000),
        ("5천만원", 50_000_000),
        ("120백만원", 120_000_000),
    ],
)
def test_digit_words_before_man(make_clause, text, expected) -> None:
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


@pytest.mark.parametrize(
    ("text", "expected"),
    [
        ("합산기준 ( 345 )백만원 이하", 345_000_000),
        ("자동차 ( 45.42 )백만원 이하", 45_420_000),
        ("(45.42)백만원", 45_420_000),
        ("총자산 ( 34,500 )만원", 345_000_000),
    ],
)
def test_unit_after_parenthesized_number(make_clause, text, expected) -> None:
    assert expected in _numbers(make_clause, text)


def test_parenthesized_number_without_unit_is_not_converted(make_clause) -> None:
    numbers = _numbers(make_clause, "(1) 345")

    assert numbers == {1.0, 345.0}


@pytest.mark.parametrize(
    ("text", "expected"),
    [
        ("(단위 : 만원)", 10000),
        ("단위: 천원", 1000),
        ("(단위：백만 원)", 1_000_000),
        ("(단위 : 호)", None),
    ],
)
def test_find_unit_note(text, expected) -> None:
    assert find_unit_note(text) == expected


def test_unit_note_only_when_whole_clause_is_note() -> None:
    assert find_unit_note("(단위 : 만원) 자산은 아래와 같습니다") is None


def test_table_unit_applies_to_table_and_rows(make_clause) -> None:
    path = ["■ 자격"]
    table = make_clause("C-aaaaaaaa-0002", "| 총자산 |\n| --- |\n| 34,500 |", path)
    row = make_clause(
        "C-aaaaaaaa-0002-r001", "총자산: 37,900", path, parent_clause_id="C-aaaaaaaa-0002"
    )
    units = {"C-aaaaaaaa-0002": 10000}

    assert 345_000_000 in list_source_numbers([table], units)
    assert 379_000_000 in list_source_numbers([row], units)
    assert 345_000_000 not in list_source_numbers([table])


def test_years_also_allow_months(make_clause) -> None:
    """「총 5년 이내」를 개월 칸과 60으로 비교한다(495). 날짜의 연도는 아니다."""
    numbers = _numbers(make_clause, "소득이 있는 업무에 종사한 기간이 총 5년 이내인 자")
    assert {5, 60} <= numbers
    dated = _numbers(make_clause, "2026년 11월 4일 공고, 2026.11.04")
    assert 2026 * 12 not in dated and 26 * 12 not in dated and 11 * 12 not in dated


def test_adult_means_nineteen(make_clause) -> None:
    """「성년자」는 민법상 만 19세다. 원문에 숫자가 없어도 19를 허용한다(539, SH 공고)."""
    adult = _numbers(make_clause, "주택공급신청자는 성년자(자녀를 부양하는 미성년 세대주 포함)")
    plain = _numbers(make_clause, "주택공급신청자는 무주택세대구성원")

    assert 19 in adult
    assert 19 not in plain

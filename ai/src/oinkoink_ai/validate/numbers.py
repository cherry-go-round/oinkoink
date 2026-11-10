"""근거 원문의 숫자·날짜와 조건식·값참조표의 값을 대조한다(P6 ③). PoC 154 `unit_values`를 옮겼다.

- 숫자 바로 뒤 단위(천원·만원·만·억·%)를 따른다. "4,542만원" → 45,420,000,
  "3억 4,500만원" → 345,000,000, "2억4천5백만원" → 245,000,000(643). 괄호로 감싼 숫자도
  같다. "( 345 )백만원" → 345,000,000(359).
- 표는 칸마다 그 열 머리글의 단위((천원)·(만원))를 쓴다. 머리글이 (천원)이면 바꾸지 않은 숫자는
  허용하지 않는다(154: 181,600(천원) → 181,600,000 통과, 181,600·18,160,000 검출).
- 글에 "천원"·"만원" 표기가 따로 있으면 단위 없는 숫자에 천원·만원 환산도 허용한다.
- 표 바로 앞 조항이 "(단위 : 만원)"뿐이면 그 표와 행의 숫자에 환산값도 허용한다(359).
- 기간 「N년」은 개월 수(N × 12)도 허용한다. 「총 5년 이내」를 개월 칸과 60으로 비교한다(495).
- 날짜는 `YYYY.MM.DD`·`YYYY-MM-DD`·`YYYY. M. D.`·`YYYY년 M월 D일`을 ISO 날짜로 읽는다.
"""

import re
from collections.abc import Iterable, Mapping
from datetime import date
from typing import Any

from oinkoink_ai.schema.codes import LocatorKind
from oinkoink_ai.schema.models import Clause

_NUMBER = re.compile(
    r"(\d{1,3}(?:,\d{3})+|\d+(?:\.\d+)?)\s*(억|백만\s*원|백만|만\s*원|만원|천원|만|퍼센트|%)?"
)
_PAREN_UNIT = re.compile(
    r"\(\s*(\d{1,3}(?:,\d{3})+|\d+(?:\.\d+)?)\s*\)\s*(억|백만\s*원|백만|만\s*원|만원|천원|만)"
)
_UNIT_NOTE = re.compile(r"\(?\s*단위\s*[:：]\s*(천\s*원|백만\s*원|만\s*원)\s*\)?")
_EOK_MAN = re.compile(r"(\d+(?:\.\d+)?)\s*억\s*(\d{1,3}(?:,\d{3})+|\d+)\s*만")
# 「천·백」 자릿수 낱말을 섞은 만 단위: "2억4천5백만원" → 245,000,000, "5천만원" → 50,000,000(643)
_DIGIT_WORD_MAN = re.compile(r"(?:(\d+)\s*억\s*)?(?:(\d+)\s*천\s*)?(?:(\d+)\s*백\s*)?만")
# 백만원: 전세임대 지원한도 표 "120백만원/호"(230). 머리글은 "백만원"을 "만원"보다 먼저 본다
_UNIT_MULT = {
    "천원": 1000,
    "만원": 10000,
    "만": 10000,
    "백만원": 1_000_000,
    "백만": 1_000_000,
    "억": 100_000_000,
}
_LABEL_MULT = {"천원": 1000, "백만원": 1_000_000, "만원": 10000}
_LOOSE = re.compile(r"천\s*원|만\s*원")
_DATE = re.compile(r"(\d{4})\s*(?:[.\-/]|년)\s*(\d{1,2})\s*(?:[.\-/]|월)\s*(\d{1,2})")
# 「5년 이내」·「7년」: 연도(4자리)·「N년 M월」 날짜는 빼고 1~2자리 햇수만 본다
_YEARS = re.compile(r"(?<![\d.,])(\d{1,2})\s*년(?!\s*\d{1,2}\s*월)")
_ISO_DATE = re.compile(r"^\d{4}-\d{2}-\d{2}$")
# 겹쳐 찾는다(앞을 보기만 함): "‘26. 12. 14."에서 (26, 12)를 버리고 (12, 14)도 본다
_MONTH_DAY = re.compile(r"(?<!\d)(?=(\d{1,2})\s*(?:[.\-/]|월)\s*(\d{1,2})(?!\d))")
_DATE_LIKE = re.compile(r"^\d{4}\s*[.\-/년]\s*\d{1,2}\s*[.\-/월]\s*\d{1,2}\s*일?\.?$")
# 「성년자」·「미성년」은 민법 제4조의 만 19세다. 원문에 숫자가 없어도 19를 근거로 본다(539)
_ADULT = re.compile(r"성년")
ADULT_AGE = 19.0
# 순위·플래그·가구원수로 흔한 값은 대조하지 않는다(PoC 154)
SKIP_NUMBERS = frozenset({0, 1, 2, 3})


def list_source_numbers(
    clauses: Iterable[Clause], table_units: Mapping[str, int] | None = None
) -> set[float]:
    """근거 조항에 나오는 숫자를 단위 환산까지 해서 허용 값으로 펼친다.

    `table_units`는 표 조항 id → 표 앞 단위 조항의 배수다(`find_unit_note`).
    """
    values: set[float] = set()
    for clause in clauses:
        is_row = clause.locator_kind in (LocatorKind.PDF_TABLE_ROW, LocatorKind.SHEET_ROW)
        numbers = _read_clause_numbers(clause.text, is_row=is_row)
        values |= numbers
        values |= {float(int(m.group(1)) * 12) for m in _YEARS.finditer(clause.text)}
        if _ADULT.search(clause.text):
            values.add(ADULT_AGE)
        mult = (table_units or {}).get(clause.parent_clause_id or clause.clause_id)
        if mult:
            values |= {_round(number * mult) for number in numbers}
    return values


def find_unit_note(text: str) -> int | None:
    """조항 전체가 "(단위 : 만원)" 꼴이면 그 배수. 아니면 None."""
    match = _UNIT_NOTE.fullmatch(text.strip())
    return _LABEL_MULT[match.group(1).replace(" ", "")] if match else None


def list_source_dates(clauses: Iterable[Clause]) -> set[str]:
    """근거 조항에 나오는 날짜(ISO 문자열)."""
    found: set[str] = set()
    for clause in clauses:
        for match in _DATE.finditer(clause.text):
            parsed = _to_iso_date(*match.groups())
            if parsed:
                found.add(parsed)
    return found


def list_source_month_days(clauses: Iterable[Clause]) -> set[tuple[int, int]]:
    """근거 조항에 나오는 (월, 일). 연도 없는 일정 표기("10.14(수)", "9월 21일")도 읽는다(230).

    "1.2%"처럼 날짜가 아닌 숫자도 걸리지만, 허용 값을 넓힐 뿐이라 대조에는 해가 없다.
    """
    found: set[tuple[int, int]] = set()
    for clause in clauses:
        for match in _MONTH_DAY.finditer(clause.text):
            month, day = int(match.group(1)), int(match.group(2))
            if 1 <= month <= 12 and 1 <= day <= 31:
                found.add((month, day))
    return found


def list_const_numbers(tree: Any) -> list[float]:
    """조건식(dict 트리)의 숫자 상수. bool은 뺀다."""
    return [v for v in _walk_consts(tree) if isinstance(v, int | float) and not isinstance(v, bool)]


def list_const_strings(tree: Any) -> list[str]:
    return [v for v in _walk_consts(tree) if isinstance(v, str)]


def is_date_like(text: str) -> bool:
    """날짜처럼 보이는 문자열(형식이 ISO가 아니어도)."""
    return bool(_DATE_LIKE.match(text.strip()))


def is_iso_date(text: str) -> bool:
    if not _ISO_DATE.match(text):
        return False
    return _to_iso_date(*text.split("-")) is not None


def _read_clause_numbers(text: str, *, is_row: bool) -> set[float]:
    values: set[float] = set()
    lines = text.splitlines()
    table = [line for line in lines if line.lstrip().startswith("|")]
    if table:  # 표 블록(마크다운): 머리글 줄의 단위를 열마다 쓴다
        values |= _read_markdown_table(table)
        rest = "\n".join(line for line in lines if not line.lstrip().startswith("|"))
        return values | _read_text_numbers(rest)
    if is_row:  # 표 행(225): "머리: 값 | 머리: 값"
        for segment in text.split(" | "):
            label, sep, value = segment.partition(": ")
            if sep:
                values |= _read_numbers(value, _find_label_mult(label))
            else:
                values |= _read_text_numbers(segment)
        return values
    return _read_text_numbers(text)


def _read_markdown_table(lines: list[str]) -> set[float]:
    rows = [[cell.strip() for cell in line.strip().strip("|").split("|")] for line in lines]
    rows = [row for row in rows if not all(re.fullmatch(r":?-{3,}:?", cell) for cell in row)]
    if not rows:
        return set()
    labels = rows[0]
    values = _read_text_numbers(" ".join(labels))
    for row in rows[1:]:
        for col, cell in enumerate(row):
            label = labels[col] if col < len(labels) else ""
            values |= _read_numbers(cell, _find_label_mult(label))
    return values


def _read_text_numbers(text: str) -> set[float]:
    return _read_numbers(text, None, loose=bool(_LOOSE.search(text)))


def _read_numbers(text: str, label_mult: int | None, *, loose: bool = False) -> set[float]:
    values: set[float] = set()
    for match in _EOK_MAN.finditer(text or ""):  # "3억 4,500만원" → 345,000,000
        eok, man = (float(g.replace(",", "")) for g in match.groups())
        values.add(_round(eok * 100_000_000 + man * 10_000))
    for match in _DIGIT_WORD_MAN.finditer(text or ""):  # "2억4천5백만원" → 245,000,000
        eok, thousands, hundreds = (int(g) if g else 0 for g in match.groups())
        if thousands or hundreds:
            values.add(float(eok * 100_000_000 + (thousands * 1000 + hundreds * 100) * 10_000))
    for match in _PAREN_UNIT.finditer(text or ""):  # "( 345 )백만원" → 345,000,000
        number = float(match.group(1).replace(",", ""))
        values.add(_round(number * _UNIT_MULT[match.group(2).replace(" ", "")]))
    for match in _NUMBER.finditer(text or ""):
        number = float(match.group(1).replace(",", ""))
        unit = (match.group(2) or "").replace(" ", "")
        if unit in _UNIT_MULT:
            values.add(_round(number * _UNIT_MULT[unit]))
        elif not unit and label_mult:
            values.add(
                _round(number * label_mult)
            )  # 머리글이 (천원)이면 바꾸지 않은 값은 허용 안 함
        else:
            values.add(number)
            if loose and not unit:
                values.update({_round(number * 1000), _round(number * 10000)})
    return values


def _round(value: float) -> float:
    return round(value, 4)  # 3.45 × 1억 = 344999999.99999994 같은 부동소수 오차를 없앤다


def _find_label_mult(label: str) -> int | None:
    return next((mult for unit, mult in _LABEL_MULT.items() if unit in label), None)


def _to_iso_date(year: str, month: str, day: str) -> str | None:
    try:
        return date(int(year), int(month), int(day)).isoformat()
    except ValueError:
        return None


def _walk_consts(node: Any) -> list[Any]:
    found: list[Any] = []
    if isinstance(node, list):
        for child in node:
            found += _walk_consts(child)
    elif isinstance(node, dict):
        if "const" in node:
            found.append(node["const"])
        for key, value in node.items():
            if key != "const":
                found += _walk_consts(value)
    return found

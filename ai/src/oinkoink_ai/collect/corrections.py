"""정정·취소 게시글을 원공고와 묶는 제목 규칙(367·368). 배치(`worker/batch.py`)가 목록 단계에서
쓴다.

LH·SH 정정은 새 게시글로 올라오고 목록에는 원본 공고 칸이 없다. 그래서 제목의 정정 표시를 떼고
남은 공고명이 같고 상품이 같은 공고를 원공고로 본다. 두 제목에 공고일이 있으면 그 날짜도 같아야
한다(368 D3). 제목만 같다고 묶지 않고, 후보가 둘 이상이면 묶지 않는다.

표시는 제목 맨 앞 괄호와 끝에서만 찾는다. 그래서 공고명 안의 「수정구」·「수정동」·「수정계약」은
정정이 아니다.
- 강한 정정(CORRECTION): 맨 앞 `[정정공고]`·`[정정]`·`[수정]`·`(수정)`·`[정정_…]`·`[재정정_…]`,
  끝 `(수정)`·`(정정)`·`: 신청기간 연장`. 원공고를 찾아 묶는다
- 약한 표시(MARKED): 맨 앞 `[변경]`, 끝 `주택정보 추가`. 묶지 않고 정정 여부만 남긴다
- 취소(CANCELLATION): 맨 앞 `[취소공고]`·`[취소]`
"""

from __future__ import annotations

import re
from collections.abc import Hashable, Iterable
from datetime import date
from enum import StrEnum


class PostKind(StrEnum):
    ORIGINAL = "ORIGINAL"
    CORRECTION = "CORRECTION"
    MARKED = "MARKED"
    CANCELLATION = "CANCELLATION"


# 제목 맨 앞 괄호 하나. 안의 말로 표시인지 가른다(지역 표시 `[인천지역본부]`는 표시가 아니다)
_LEADING = re.compile(r"^\s*[\[(（【]([^\])）】]*)[\])）】]\s*")
_LEADING_KINDS = (
    ("취소", PostKind.CANCELLATION),
    ("재정정", PostKind.CORRECTION),
    ("정정", PostKind.CORRECTION),
    ("수정", PostKind.CORRECTION),
    ("변경", PostKind.MARKED),
)
# 제목 끝 표시
_TRAILING = (
    (re.compile(r"\s*[(（]\s*(?:수정|정정)\s*[)）]\s*$"), PostKind.CORRECTION),
    (re.compile(r"\s*[:：]?\s*(?:신청)?\s*기간\s*연장\s*$"), PostKind.CORRECTION),
    (re.compile(r"\s+[가-힣]*\s*추가\s*$"), PostKind.MARKED),
)
_SPACES = re.compile(r"\s+")
# 맨 앞 괄호 안 표시 낱말 앞의 날짜(공백을 지운 뒤). 「'26.10.21.」·「2026.10.21.」
_MARK_DATE = re.compile(r"^'?(?:\d{4}|\d{2})[.\-]\d{1,2}[.\-]\d{1,2}\.?")
# 공고일 낱말. 「2026. 8. 28.」·「26. 1.30.」·「2026.11.05」·「2025.12.31.공고」
_DATE_TEXT = r"(\d{4}|\d{2})\s*[.\-]\s*(\d{1,2})\s*[.\-]\s*(\d{1,2})\s*\.?\s*(?:공고)?"
_DATE = re.compile(_DATE_TEXT)
# 날짜만 든 괄호는 통째로, 다른 말과 섞인 괄호(`(지원주택, 2025. 2. 21. 공고)`)는 날짜만 뗀다
_DATE_PARENS = re.compile(rf"\(\s*{_DATE_TEXT}\s*\)")
_DATE_IN_PARENS = re.compile(rf"\s*,\s*{_DATE_TEXT}(?=\s*\))")
_BRACKETS = str.maketrans({"（": "(", "）": ")", "【": "[", "】": "]", "•": "·", "ㆍ": "·"})


def _read_leading(title: str) -> tuple[PostKind, int] | None:
    found = _LEADING.match(title)
    if found is None:
        return None
    # 정정 날짜를 앞에 쓴 표시: "('26.10.21. 정정)"(757 LH 창녕영산 937)
    word = _MARK_DATE.sub("", re.sub(r"[\s_]", "", found.group(1)))
    for prefix, kind in _LEADING_KINDS:
        if word.startswith(prefix):
            return kind, found.end()
    return None


def read_post_kind(title: str) -> PostKind:
    """제목 맨 앞 표시, 없으면 끝 표시로 가른다. 정정이 거듭되면 첫 표시를 본다."""
    leading = _read_leading(title)
    if leading is not None:
        return leading[0]
    for pattern, kind in _TRAILING:
        if pattern.search(title):
            return kind
    return PostKind.ORIGINAL


def normalize_notice_name(title: str) -> str:
    """표시와 공고일을 떼고 괄호 모양·가운뎃점·공백을 맞춘 공고명. 「…정정공고」는 「…공고」다."""
    name = title.translate(_BRACKETS)
    while (leading := _read_leading(name)) is not None:
        name = name[leading[1] :]
    stripped = True
    while stripped:
        stripped = False
        for pattern, _ in _TRAILING:
            name, count = pattern.subn("", name)
            stripped = stripped or count > 0
    name = _DATE_IN_PARENS.sub("", _DATE_PARENS.sub(" ", name)).replace("정정공고", "공고")
    return _SPACES.sub(" ", name).strip()


def read_notice_date(title: str) -> date | None:
    """제목의 첫 공고일. 없거나 날짜가 아니면 None. 두 자리 연도는 2000년대로 본다.

    맨 앞 정정 표시의 날짜(「('26.10.21. 정정)」, 757)는 정정일이라 표시를 뗀 뒤 찾는다.
    """
    text = title.translate(_BRACKETS)
    while (leading := _read_leading(text)) is not None:
        text = text[leading[1] :]
    found = _DATE.search(text)
    if found is None:
        return None
    year, month, day = (int(part) for part in found.groups())
    try:
        return date(year + 2000 if year < 100 else year, month, day)
    except ValueError:
        return None


def is_same_notice(title: str, other: str) -> bool:
    """공고명이 같고, 두 제목에 공고일이 모두 있으면 날짜도 같다."""
    if normalize_notice_name(title) != normalize_notice_name(other):
        return False
    day, other_day = read_notice_date(title), read_notice_date(other)
    return day is None or other_day is None or day == other_day


def find_original[Key: Hashable](
    title: str, product_key: str, candidates: Iterable[tuple[Key, str, str]]
) -> Key | None:
    """(키, 제목, 상품 키) 후보 중 같은 공고(`is_same_notice`)·같은 상품이 하나뿐이면 그 키."""
    matched = [
        key
        for key, other, key_product in candidates
        if key_product == product_key and is_same_notice(title, other)
    ]
    return matched[0] if len(matched) == 1 else None

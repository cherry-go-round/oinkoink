"""정정·취소 게시글을 원공고와 묶는 제목 규칙(367). 배치(`worker/batch.py`)가 목록 단계에서 쓴다.

LH 정정은 새 게시글(새 `PAN_ID`)로 올라오고 공식 API 목록에는 원본 공고 칸이 없다. 그래서 제목
앞의 정정 표시(`[정정공고]`)를 떼고 남은 공고명이 같고 상품이 같은 공고를 원공고로 본다. 제목만
같다고 묶지 않는다. 후보가 둘 이상이면 묶지 않는다. SH(368)도 같은 함수를 쓸 수 있게 기관과
상관없이 둔다.
"""

from __future__ import annotations

import re
from collections.abc import Hashable, Iterable
from enum import StrEnum


class PostKind(StrEnum):
    ORIGINAL = "ORIGINAL"
    CORRECTION = "CORRECTION"
    CANCELLATION = "CANCELLATION"


# 제목 맨 앞의 표시 하나. "[정정공고]"·"(정정 공고)"·"【취소공고】"처럼 괄호와 띄어쓰기가 다르다
_MARKER = re.compile(r"^\s*[\[(（【]\s*(정정|취소)\s*공고\s*[\])）】]\s*")
_SPACES = re.compile(r"\s+")
# 공고일·정정일 괄호. 정정 글은 원공고와 다른 날짜를 단다(「…모집공고(2026.11.05)」, LH 0000061206)
_DATE = re.compile(
    r"\(\s*(?:\d{2}|\d{4})\s*[.\-]\s*\d{1,2}\s*[.\-]\s*\d{1,2}\s*\.?\s*(?:공고)?\s*\)"
)
_BRACKETS = str.maketrans({"（": "(", "）": ")", "【": "[", "】": "]", "•": "·", "ㆍ": "·"})
_KINDS = {"정정": PostKind.CORRECTION, "취소": PostKind.CANCELLATION}


def read_post_kind(title: str) -> PostKind:
    """제목 맨 앞 표시로 가른다. 정정이 거듭되면(「[정정공고][정정공고]」) 첫 표시를 본다."""
    found = _MARKER.match(title)
    return _KINDS[found.group(1)] if found else PostKind.ORIGINAL


def normalize_notice_name(title: str) -> str:
    """정정·취소 표시와 날짜 괄호를 떼고 괄호 모양·가운뎃점·공백을 맞춘 공고명."""
    name = title
    while found := _MARKER.match(name):
        name = name[found.end() :]
    name = _DATE.sub(" ", name.translate(_BRACKETS))
    return _SPACES.sub(" ", name).strip()


def find_original[Key: Hashable](
    name: str, product_key: str, candidates: Iterable[tuple[Key, str, str]]
) -> Key | None:
    """(키, 제목, 상품 키) 후보 중 공고명·상품이 같은 것이 하나뿐이면 그 키, 아니면 None."""
    matched = [
        key
        for key, title, key_product in candidates
        if key_product == product_key and normalize_notice_name(title) == name
    ]
    return matched[0] if len(matched) == 1 else None

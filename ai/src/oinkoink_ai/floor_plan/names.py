"""단지 이름·주소 다듬기(623). 마이홈포털·SH주택정보에서 단지를 찾을 때 쓴다."""

from __future__ import annotations

import re

# SH 리츠 표기("_서울리츠2호")
_REIT = re.compile(r"서울리츠\s*\d*\s*호")
# 단지 이름에 붙어 검색을 방해하는 말(공급 유형·건물 종류). 마이홈포털 검색에서만 뺀다
_NOISE_WORDS = re.compile(
    r"통합공공임대|국민임대|영구임대|공공임대|행복주택|장기전세|임대주택|아파트|주공|단지|블록",
)
_PARENS = re.compile(r"\([^()]*\)")
# 도로명 + 건물번호. "은봉로166번길 27", "관골2길 24-5"
_ROAD = re.compile(r"([가-힣A-Za-z0-9]+(?:로|길))\s*(\d+(?:-\d+)?)")
# 시도 옛 이름 → 마이홈포털 이름(2026 통합·특별자치 개편)
SIDO_ALIASES = {
    "광주광역시": "전남광주통합특별시",
    "전라남도": "전남광주통합특별시",
    "전라북도": "전북특별자치도",
    "강원도": "강원특별자치도",
}


def clean_complex_name(
    name: str, *, drop_words: tuple[str, ...] = (), drop_noise: bool = False
) -> str:
    """괄호·리츠 표기·밑줄·공백을 뺀 이름. `drop_words`(구 이름 등)도 빼고, `drop_noise`면 공급
    유형·건물 종류 낱말(「국민임대」·「주공」·「단지」 등)도 뺀다."""
    text = _REIT.sub(" ", _PARENS.sub(" ", name))
    for word in drop_words:
        if word:
            text = text.replace(word, " ")
    if drop_noise:
        text = _NOISE_WORDS.sub(" ", text)
    return re.sub(r"[\s_]+", "", text)


def build_road_key(address: str | None) -> str | None:
    """주소 → 도로명·건물번호 키("은봉로166번길27"). 도로명 주소가 아니면 None."""
    if not address:
        return None
    match = _ROAD.search(_PARENS.sub(" ", address))
    if match is None:
        return None
    return match.group(1) + match.group(2)


def split_region(address: str | None) -> tuple[str, list[str]] | None:
    """주소 → (시도, 나머지 낱말들). 시도 옛 이름은 지금 이름으로 바꾼다."""
    if not address:
        return None
    words = _PARENS.sub(" ", address).split()
    if len(words) < 2:
        return None
    return SIDO_ALIASES.get(words[0], words[0]), words[1:]


def strip_region_suffix(word: str) -> str:
    """「평택시」→「평택」, 「남동구」→「남동」, 「인천광역시」→「인천」."""
    for suffix in ("특별자치시", "특별자치도", "광역시", "특별시", "시", "군", "구", "도"):
        if word.endswith(suffix) and len(word) > len(suffix) + 1:
            return word[: -len(suffix)]
    return word

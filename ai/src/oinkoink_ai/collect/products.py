"""수집한 공고의 상품(공급 유형 매핑 행) 정하기. 배치 흐름(294)이 공고 처리 전에 쓴다.

기관 목록의 유형 코드로 매핑 행 후보를 고르고, 후보가 여럿이면 제목으로 가른다(-297 시드 주석:
LH 매입임대·전세임대·공공임대는 여러 상품이 같은 코드). 코드에 매핑에 없는 유형까지 섞여 있으면
후보가 하나여도 제목을 본다(373). 못 고르면 None이고 배치는 UNCLASSIFIED로 센다(처리하지 않음).
코드 칸 이름은 기관마다 다르다(LH 목록 유형 코드, SH 게시판 필터 코드, GH 목록 유형 이름).
"""

from __future__ import annotations

import re
from collections.abc import Sequence

from oinkoink_ai.collect.models import CollectedNotice, ListedNotice
from oinkoink_ai.schema.codes import Agency
from oinkoink_ai.store.collect_store import SupplyTypeMapping

# 기관 목록 행에서 매핑 `source_codes_json`과 맞춰 볼 칸
_CODE_FIELDS: dict[Agency, tuple[str, ...]] = {
    Agency.LH: ("UPP_AIS_TP_CD", "AIS_TP_CD"),
    Agency.SH: ("splyTy",),  # 게시판 주택임대 종류 필터 코드(295)
    Agency.GH: ("bizTyNm",),  # 목록 행의 유형 이름(296). 숫자 코드는 일부 행에만 있다
}
# 코드만으로 상품을 정할 수 없는 값. SH 02 "국민공공임대" 필터에는 재개발임대·공공원룸 등이 섞인다
# (11/03 2015년 이후 45건 중 27건, 373). 13 "도시형생활"에는 매입임대 공고와 원룸·협동조합주택 등이
# 섞인다(11/07 최근 2년 19건 중 매입임대 8건, 307)
_MIXED_CODES: dict[Agency, frozenset[str]] = {Agency.SH: frozenset({"02", "13"})}
# 이름 비교 전에 지우는 글자: 공백·가운뎃점·괄호(매핑 키 정규화와 같다)와 "주택". 공고 제목은
# "매입임대주택Ⅰ"처럼 상품명 사이에 "주택"을 넣는다(295, SH "신혼·신생아 매입임대주택Ⅰ")
_NAME_NOISE = re.compile(r"[\s·•ㆍ()（）\[\]]|주택")
# 상품 번호를 아라비아 숫자로 쓴 제목("매입임대주택2", SH 299476). "매입임대주택 2차"는 상품 번호가
# 아니다(373)
_ARABIC_PRODUCT_NUMBER = re.compile(r"(?<=임대)[12](?![\d차호단])")
_ROMAN_NUMBERS = {"1": "Ⅰ", "2": "Ⅱ"}
# 상품 번호를 유형으로 앞에 쓴 제목("신혼 · 신생아 (Ⅰ유형) 전세임대", SH 302368). 번호를 상품명
# 뒤로 옮긴다(307)
_TYPE_PRODUCT_NUMBER = re.compile(r"([ⅠⅡ])유형(\w*?임대)")


def classify_product(
    notice: ListedNotice | CollectedNotice, mappings: Sequence[SupplyTypeMapping]
) -> SupplyTypeMapping | None:
    """코드가 맞는 매핑 행이 하나면 그 행, 여럿이면 제목에 상품명이 든 행이 하나일 때 그 행.

    여러 유형이 섞인 코드(`_MIXED_CODES`)는 행이 하나여도 제목에 상품명이 있어야 한다.
    목록 칸과 제목만 보므로 상세·첨부를 받기 전(목록 단계)에도 쓴다.
    """
    fields = _CODE_FIELDS.get(notice.agency)
    if not fields:
        return None
    codes = {name: str(notice.listing.get(name) or "") for name in fields}
    candidates = [m for m in mappings if any(_match_codes(c, codes) for c in m.source_codes)]
    is_mixed = not _MIXED_CODES.get(notice.agency, frozenset()).isdisjoint(codes.values())
    if len(candidates) == 1 and not is_mixed:
        return candidates[0]
    title = normalize_name(notice.title)
    by_title = [m for m in candidates if normalize_name(m.supply_type_name) in title]
    return by_title[0] if len(by_title) == 1 else None


def normalize_name(text: str) -> str:
    name = _NAME_NOISE.sub("", text)
    name = _ARABIC_PRODUCT_NUMBER.sub(lambda m: _ROMAN_NUMBERS[m.group()], name)
    return _TYPE_PRODUCT_NUMBER.sub(r"\2\1", name)


def _match_codes(source: dict[str, object], codes: dict[str, str]) -> bool:
    return bool(source) and all(codes.get(k) == str(v) for k, v in source.items())

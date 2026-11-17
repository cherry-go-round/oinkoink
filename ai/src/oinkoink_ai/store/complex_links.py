"""모집단위·주택형을 공고 단지·공급 주택형에 잇기(784).

추출 모집단위 이름(「고덕 A-10」)과 기관 단지 이름(「평택고덕AB-10(공임리츠) Ab-10」),
추출 주택형(`084.9700A`·`26`)과 LH 공급 주택형(`84.9700A`·`26(고령자)`)은 표기가 다르다.
적재할 때 규칙으로 한 번 맞춰 연결 표(`recruitment_unit_complex_link`·`house_type_complex_link`)에
저장한다. 못 맞추면 행을 두지 않는다. 잘못된 단지·금액을 보여 주는 것보다 없는 편이 낫다.

- 단지: BE `ComplexMatchRule`(-608·-636)을 옮기고 두 규칙을 더했다. 전체 이름이 포함 관계
  (「경산삼주봉황1」 ↔ 「…1차」), 블록 숫자가 같고 글자가 포함 관계(「A-10」 ↔ 「AB-10」).
- 주택형: LH 공급 행은 신청 계층별로 나뉘어 있다(「26(고령자)」·「26(청년)」).
  괄호를 뺀 키(`build_house_type_key`)로 같은 주택형을 묶고, 그 키로 잇는다.
- 평면도: 같은 키를 평면도 문서 `payload_json.house_type_key`에 둔다(799). 화면이 배정·임대조건·
  평면도를 이 키로 맞춘다.

대상은 LH 공고(모집단위·주택형·평면도)와 SH·GH 공고(모집단위만, 814)다. 주택형 정답 목록
(공급정보)은 LH에만 있다. SH는 주택 묶음 모집단위도 잇는다(814 단지 이름이 모집단위 이름이다).
"""

from __future__ import annotations

import re
from collections import Counter
from collections.abc import Sequence
from dataclasses import dataclass, field
from enum import StrEnum

import psycopg
from psycopg.rows import dict_row
from psycopg.types.json import Jsonb

from oinkoink_ai.store.floor_plan_store import FLOOR_PLAN_LABEL

# ---- 단지 맞추기(BE ComplexMatchRule)

# 상품·블록 표기라 지명 비교에서 빼는 말. BE·FE 목록과 같다
_NAME_NOISE_WORDS = (
    "통합공공임대",
    "공공임대",
    "국민임대",
    "영구임대",
    "행복주택",
    "아파트",
    "역세권",
    "블록",
    "단지",
)
_FULL_NAME_NOISE_WORDS = ("경기행복주택", *_NAME_NOISE_WORDS)
_SEOUL_REITS = re.compile(r"서울리츠\d*호")
_NON_NAME_CHARACTER = re.compile(r"[^가-힣a-z0-9]")
_PARENTHESES = re.compile(r"\([^)]*\)")
_NON_HANGUL = re.compile(r"[^가-힣]")
# 영문 1~3자 + (하이픈) + 숫자(+ 하이픈 숫자). 예: B-4, B2, A-10, Aab1, RH10-2
_BLOCK_CODE = re.compile(r"(?<![A-Za-z0-9])([A-Za-z]{1,3})-?(\d{1,3}(?:-\d{1,2})?)(?![0-9])")
_MIN_CORE_LENGTH = 2
# 전체 이름 포함 관계로 맞출 때 짧은 이름(「고덕」)이 여러 단지에 걸리지 않게 하는 최소 길이
_MIN_CONTAINED_LENGTH = 4


class UnitMatchMethod(StrEnum):
    """모집단위 → 단지를 맞춘 규칙(DB `recruitment_unit_complex_link.match_method`)."""

    FULL_NAME = "FULL_NAME"  # 상품 표기를 뺀 전체 이름이 같거나 포함 관계
    NAME_CORE = "NAME_CORE"  # 지명이 서로 포함됨
    ONLY_COMPLEX = "ONLY_COMPLEX"  # 공고의 단지가 하나뿐
    BLOCK_CODE = "BLOCK_CODE"  # 블록 코드가 같음


def _build_full_name(name: str | None) -> str:
    """리츠 표기·공백·괄호·기호·상품 표기를 뺀 소문자 이름. 괄호 안 글자와 영문·숫자는 남긴다."""
    text = _NON_NAME_CHARACTER.sub("", _SEOUL_REITS.sub("", (name or "").lower()))
    for word in _FULL_NAME_NOISE_WORDS:
        text = text.replace(word, "")
    return text


def _build_name_core(name: str | None) -> str:
    """괄호 안·한글 아닌 글자·상품 표기를 뺀 지명."""
    text = _NON_HANGUL.sub("", _PARENTHESES.sub("", name or ""))
    for word in _NAME_NOISE_WORDS:
        text = text.replace(word, "")
    return text


def _list_block_codes(name: str | None) -> list[tuple[str, str]]:
    """이름 안의 블록 코드 (글자 대문자, 숫자). 괄호 안도 본다. 예: 「AB-10」 → ("AB", "10")."""
    return [
        (m.group(1).upper(), m.group(2).replace("-", "")) for m in _BLOCK_CODE.finditer(name or "")
    ]


def _find_single(indexes: Sequence[int]) -> int | None:
    return indexes[0] if len(indexes) == 1 else None


def find_complex_index(
    complex_names: Sequence[str | None], unit_name: str | None
) -> tuple[int, UnitMatchMethod] | None:
    """모집단위 이름에 맞는 단지 순번(0부터)과 규칙. 고를 수 없으면 None.

    1. 전체 이름이 같은 단지가 하나
    2. 전체 이름이 포함 관계인 단지가 하나
    3. 지명이 서로 포함되는 단지가 하나
    4. 지명이 하나도 안 맞고 단지가 하나뿐
    5. 후보 중 블록 코드가 같은 단지가 하나
    6. 후보 중 블록 숫자가 같고 글자가 포함 관계인 단지가 하나

    2·6은 BE 규칙에 없는 것을 더했다. 나머지 순서는 BE와 같다. 1~3에서는 양쪽 블록 코드의 숫자가
    다르면 후보에서 뺀다(`_has_same_block`).
    """
    if not complex_names:
        return None
    unit_blocks = _list_block_codes(unit_name)
    unit_full = _build_full_name(unit_name)
    if len(unit_full) >= _MIN_CORE_LENGTH:
        fulls = [_build_full_name(name) for name in complex_names]
        same = _find_single([i for i, full in enumerate(fulls) if full == unit_full])
        if same is not None:
            return same, UnitMatchMethod.FULL_NAME
        if len(unit_full) >= _MIN_CONTAINED_LENGTH:
            contained = _find_single(
                [
                    i
                    for i, full in enumerate(fulls)
                    if len(full) >= _MIN_CONTAINED_LENGTH
                    and (unit_full in full or full in unit_full)
                    and _has_same_block(unit_blocks, complex_names[i])
                ]
            )
            if contained is not None:
                return contained, UnitMatchMethod.FULL_NAME
    unit_core = _build_name_core(unit_name)
    name_matched: list[int] = []
    if len(unit_core) >= _MIN_CORE_LENGTH:
        for index, name in enumerate(complex_names):
            core = _build_name_core(name)
            if (
                len(core) >= _MIN_CORE_LENGTH
                and (core in unit_core or unit_core in core)
                and _has_same_block(unit_blocks, name)
            ):
                name_matched.append(index)
    if len(name_matched) == 1:
        return name_matched[0], UnitMatchMethod.NAME_CORE
    if not name_matched and len(complex_names) == 1:
        return 0, UnitMatchMethod.ONLY_COMPLEX
    candidates = name_matched or list(range(len(complex_names)))
    found = _find_by_block_code(complex_names, candidates, unit_blocks)
    return (found, UnitMatchMethod.BLOCK_CODE) if found is not None else None


def _has_same_block(unit_blocks: Sequence[tuple[str, str]], complex_name: str | None) -> bool:
    """양쪽에 블록 코드가 있으면 숫자가 같은 코드가 하나는 있어야 한다. 한쪽이라도 없으면 참.

    BE 규칙에 없는 것을 더했다. 지명만 같은 다른 블록을 막는다
    (「남양주별내 A1-2」 ↔ 「남양주별내 A24BL」).
    """
    complex_blocks = _list_block_codes(complex_name)
    if not unit_blocks or not complex_blocks:
        return True
    return any(
        digits == unit_digits for _, digits in complex_blocks for _, unit_digits in unit_blocks
    )


def _find_by_block_code(
    complex_names: Sequence[str | None],
    candidates: Sequence[int],
    unit_blocks: Sequence[tuple[str, str]],
) -> int | None:
    """블록 코드가 같은 후보가 하나면 그 단지.

    같은 코드가 없으면 숫자가 같고 글자가 포함 관계인 후보가 하나일 때 그 단지다.
    """
    if not unit_blocks:
        return None
    unit_codes = {letters + digits for letters, digits in unit_blocks}
    exact = [
        i
        for i in candidates
        if unit_codes
        & {letters + digits for letters, digits in _list_block_codes(complex_names[i])}
    ]
    if exact:
        return _find_single(exact)
    loose = [
        i
        for i in candidates
        if any(
            digits == unit_digits and (letters in unit_letters or unit_letters in letters)
            for letters, digits in _list_block_codes(complex_names[i])
            for unit_letters, unit_digits in unit_blocks
        )
    ]
    return _find_single(loose)


# ---- 주택형 맞추기

# 주택형 이름 뒤의 대상 표기. 「26A-1형[고령자(주거약자용)]」처럼 대괄호 안에 괄호가 들기도 한다
_BRACKETS = re.compile(r"\[[^\]]*\]")
# 안쪽 괄호 하나. 괄호가 겹치면(「36A-1형(고령자(주거약자용))」) 안쪽부터 지운다
_INNER_PARENTHESES = re.compile(r"\([^()]*\)")
# 대상 표기만 남은 조각. 숫자도 영문도 없다(괄호 없이 붙은 「16형 대학생 청년」의 「대학생」)
_TARGET_ONLY = re.compile(r"^[^0-9A-Za-z]+$")
# 앞 0·정수·소수·글자(+ 「-1」·「-S」 같은 꼬리).
# 예: 084.9700A → (84, .9700, A), 31A-1 → (31, -, A-1), 44A-S → (44, -, A-S)
_HOUSE_TYPE = re.compile(r"^0*(\d+)(\.\d+)?([A-Za-z]*(?:-(?:\d+|[A-Za-z]+))?)")
# 범위 표기(「44A-S~44R-S」 복층 여러 타입을 한 줄로 쓴 것)
_RANGE = "~"
# 범위·꼬리 앞뒤에 끼어든 공백(「23A-S~ 23C-S」, 「38A-S~38F -S」)
_RANGE_SPACE = re.compile(r"\s*~\s*")
_TAIL_SPACE = re.compile(r"\s+-(?=[0-9A-Za-z])")
# 한 이름에 주택형이 여럿일 때의 구분(「26A/26B」, 「31B,S」, 「26C 36A」)
_PIECE_SPLIT = re.compile(r"[/,·\s]+")


class HouseTypeMatchMethod(StrEnum):
    """주택형을 맞춘 규칙(DB `house_type_complex_link.match_method`). 약한 순서는 아래로."""

    SAME_TEXT = "SAME_TEXT"  # 괄호·「형」·공백을 뺀 원값이 같음
    SAME_KEY = "SAME_KEY"  # 주택형 키가 같음
    SAME_AREA = "SAME_AREA"  # 전용면적(소수 2자리)과 글자가 같음
    ONLY_NUMBER = "ONLY_NUMBER"  # 같은 정수의 주택형이 단지에 하나뿐


_METHOD_ORDER = list(HouseTypeMatchMethod)


def _list_house_type_pieces(text: str) -> list[str]:
    """괄호·대괄호 안(대상 표기)을 빼고 주택형 조각으로 나눈다. 「형」을 빼고 영문은 대문자로.

    - 숫자도 영문도 없는 조각은 뺀다. 괄호 없이 붙은 대상 표기다(「16형 대학생 청년」의 「대학생」).
    - 숫자로 시작하지 않는 조각은 앞 조각의 숫자를 붙인다.
      예: 「31B,S」 → 31B·31S, 「36B/B-1」 → 36B·36B-1
    - 범위 표기는 한 조각이다. 「~」 앞뒤와 꼬리 「-」 앞 공백은 붙인다.
      예: 「23A-S~ 23C-S」 → 23A-S~23C-S, 「38A-S~38F -S」 → 38A-S~38F-S
    """
    plain = _BRACKETS.sub(" ", text)
    while (inner := _INNER_PARENTHESES.sub(" ", plain)) != plain:
        plain = inner
    plain = _TAIL_SPACE.sub("-", _RANGE_SPACE.sub(_RANGE, plain))
    pieces = []
    previous_number = ""
    for raw in _PIECE_SPLIT.split(plain):
        piece = raw.replace("형", "").upper()
        if not piece or _TARGET_ONLY.match(piece):
            continue
        if not piece[0].isdigit():
            piece = previous_number + piece
        number = re.match(r"^0*(\d+)", piece)
        previous_number = number.group(1) if number else previous_number
        pieces.append(piece)
    return pieces


def _strip_house_type(text: str) -> str:
    """조각을 「/」로 이은 원값. 원값끼리 비교할 때 쓴다."""
    return "/".join(_list_house_type_pieces(text))


def _build_piece_key(piece: str) -> str | None:
    if (
        _RANGE in piece
    ):  # 범위는 양 끝 키를 「~」로 잇는다. 「44A-S~44R-S」는 「44A」와 다른 주택형이다
        ends = [_build_single_key(end) for end in piece.split(_RANGE)]
        if any(end is None for end in ends):
            return None
        return _RANGE.join(end for end in ends if end is not None)
    return _build_single_key(piece)


def _build_single_key(piece: str) -> str | None:
    match = _HOUSE_TYPE.match(piece)
    if match is None:
        return None
    number, decimals, letters = match.groups()
    if decimals:
        return f"{int(number) + float(decimals):.2f}{letters}"
    return f"{int(number)}{letters}"


def build_house_type_key(house_type: str) -> str | None:
    """공급 주택형 원값의 키. 신청 계층 표기를 빼서 같은 주택형이 같은 키가 된다.

    숫자로 시작하지 않는 조각이 있으면 None이다.

    예: 「26(고령자)」·「26(청년)」 → 26, 「16A형(대학생, 청년)」 → 16A, 「84.9700A」 → 84.97A,
    「31A-1형(주거약자)」 → 31A-1, 「21Aa/21Ab(…)」 → 21AA/21AB,
    「44A-S~44R-S형(청년)」 → 44A-S~44R-S.
    """
    keys = [_build_piece_key(p) for p in _list_house_type_pieces(house_type)]
    if not keys or any(k is None for k in keys):
        return None
    return "/".join(k for k in keys if k is not None)


@dataclass(frozen=True)
class SupplyHouseType:
    """맞출 대상인 단지의 공급 주택형 한 줄."""

    house_type: str
    exclusive_area: float | None
    key: str | None


def _key_number(key: str) -> int | None:
    match = re.match(r"^(\d+)", key)
    return int(match.group(1)) if match else None


def find_house_type_keys(
    house_type: str, supply: Sequence[SupplyHouseType]
) -> tuple[list[str], HouseTypeMatchMethod] | None:
    """추출 주택형(여럿일 수 있음: 「26A/26B」, 「31B,S」)에 맞는 공급 주택형 키들과 가장 약한 규칙.

    조각마다 하나의 키로 맞아야 성공이다. 하나라도 못 맞추면 None.
    """
    stripped = _strip_house_type(house_type)
    same_text = sorted(
        {s.key for s in supply if s.key and _strip_house_type(s.house_type) == stripped}
    )
    if len(same_text) == 1:
        return same_text, HouseTypeMatchMethod.SAME_TEXT
    keys: list[str] = []
    methods: list[HouseTypeMatchMethod] = []
    for piece in _list_house_type_pieces(house_type):
        found = _find_piece_key(piece, supply)
        if found is None:
            return None
        keys.append(found[0])
        methods.append(found[1])
    if not keys:
        return None
    weakest = max(methods, key=_METHOD_ORDER.index)
    return sorted(set(keys), key=keys.index), weakest


def _find_piece_key(
    piece: str, supply: Sequence[SupplyHouseType]
) -> tuple[str, HouseTypeMatchMethod] | None:
    key = _build_piece_key(piece)
    if key is None:
        return None
    supply_keys = {s.key for s in supply if s.key}
    if key in supply_keys:
        return key, HouseTypeMatchMethod.SAME_KEY
    if _RANGE in piece:  # 범위는 키가 같을 때만 잇는다. 면적·정수로 한 타입에 붙이지 않는다
        return None
    match = _HOUSE_TYPE.match(piece)
    if match and match.group(2):  # 소수가 있으면 전용면적으로 맞춘다
        area = int(match.group(1)) + float(match.group(2))
        letters = match.group(3)
        by_area = {
            s.key
            for s in supply
            if s.key
            and s.exclusive_area is not None
            and round(s.exclusive_area, 2) == round(area, 2)
            and s.key.endswith(letters)
        }
        if len(by_area) == 1:
            return by_area.pop(), HouseTypeMatchMethod.SAME_AREA
        return None
    number = _key_number(key)
    same_number = {k for k in supply_keys if _key_number(k) == number}
    if len(same_number) == 1:
        return same_number.pop(), HouseTypeMatchMethod.ONLY_NUMBER
    return None


# ---- 맞추기(DB 없이). 저장 경로와 점검(-817 `lh_crosscheck`)이 같이 쓴다


@dataclass(frozen=True)
class UnitRow:
    """맞출 모집단위 한 줄. `unit_id`는 DB id든 추출 id든 부르는 쪽이 정한다."""

    unit_id: object
    name: str | None
    unit_kind: str


@dataclass(frozen=True)
class HouseTypeRow:
    """맞출 배정·임대조건 한 줄. `kind`는 ALLOCATION·RENT. 공고 전체 행은 `unit_id`가 없다."""

    kind: str
    row_id: object
    unit_id: object | None
    house_type: str


def match_unit_complexes(
    units: Sequence[UnitRow], complex_names: Sequence[str | None], *, any_kind: bool = False
) -> list[tuple[object, int | None, UnitMatchMethod | None]]:
    """모집단위마다 (모집단위 id, 단지 순번, 규칙). 못 맞추면 순번·규칙이 None이다.

    단지형(`COMPLEX`)만 맞춘다. `any_kind`면 종류와 상관없이 맞춘다(SH 주택 묶음, 814).
    단지형이 아닌 모집단위는 결과에 넣지 않는다.
    """
    matched: list[tuple[object, int | None, UnitMatchMethod | None]] = []
    for unit in units:
        if not any_kind and unit.unit_kind != "COMPLEX":
            continue
        found = find_complex_index(complex_names, unit.name)
        matched.append((unit.unit_id, *found) if found else (unit.unit_id, None, None))
    return matched


def match_house_type_rows(
    rows: Sequence[HouseTypeRow],
    complex_ids: Sequence[object],
    supply: dict[object, list[SupplyHouseType]],
    unit_complex: dict[object, object],
) -> list[tuple[HouseTypeRow, list[tuple[object, list[str], HouseTypeMatchMethod]]]]:
    """배정·임대조건 행마다 (행, [(단지 id, 공급 주택형 키들, 규칙)]). 못 맞추면 빈 목록이다.

    - 모집단위가 단지에 이어졌으면 그 단지에서만 찾는다.
    - 모집단위가 없으면(공고 전체 행) 그 주택형이 있는 단지마다 잇는다.
    - 모집단위가 있는데 단지를 못 맞췄으면, 주택형이 맞는 단지가 하나일 때만 잇는다.
    """
    result = []
    for row in rows:
        targets = [unit_complex[row.unit_id]] if row.unit_id in unit_complex else complex_ids
        matches = []
        for complex_id in targets:
            houses = supply.get(complex_id, [])
            found = find_house_type_keys(row.house_type, houses) if houses else None
            if found is not None:
                matches.append((complex_id, found[0], found[1]))
        if row.unit_id is not None and row.unit_id not in unit_complex and len(matches) > 1:
            matches = []
        result.append((row, matches))
    return result


# ---- DB 저장

# 다시 받을 때 줄어든 주택형 행은 지우지 못해 남는다(783).
# 단지의 가장 최근 저장보다 이만큼 이전이면 옛 행이다
_STALE_HOUSE_TYPE = "10 minutes"
# 평면도 문서 `payload_json`의 주택형 키 칸(799)
_FLOOR_PLAN_KEY = "house_type_key"
# 모집단위만 잇는 기관(814). 공급 주택형 목록이 없어 주택형·평면도 키는 건너뛴다
_UNIT_ONLY_AGENCIES = frozenset({"SH", "GH"})


@dataclass
class ComplexLinkSummary:
    """한 공고 버전을 맞춘 결과. 로그·`link-complexes` 집계용."""

    notice_version_id: str
    units: Counter[str] = field(default_factory=Counter)  # 규칙별 수, 못 맞춘 것은 "UNMATCHED"
    house_types: Counter[str] = field(default_factory=Counter)
    unit_links: list[tuple[int, int, UnitMatchMethod, str]] = field(default_factory=list)
    house_type_links: list[tuple[str, int, int, str, HouseTypeMatchMethod]] = field(
        default_factory=list
    )
    keys_filled: int = 0  # 비었거나 키 규칙이 바뀌어 고쳐 쓴 공급 주택형 행 수
    floor_plans: Counter[str] = field(default_factory=Counter)  # "KEYED"·"UNMATCHED"
    # 키가 바뀐 평면도 문서 (document_id, 새 키). 못 맞추면 None이고 저장할 때 키를 지운다
    floor_plan_keys: list[tuple[int, str | None]] = field(default_factory=list)


def save_complex_links(
    conn: psycopg.Connection, notice_version_id: str, *, apply: bool = True
) -> ComplexLinkSummary | None:
    """공고 버전(계약 id NV-…)의 공개 차수를 단지·공급 주택형에 맞춰 연결 행을 저장한다.

    LH·SH·GH 공고가 아니거나, 공개 차수·단지가 없으면 None. `apply`가 아니면 맞추기만 하고 쓰지
    않는다. 같은 차수를 다시 돌리면 같은 행을 덮어쓴다. LH는 같은 공고 버전 평면도 문서의 주택형
    키도 채운다. SH·GH는 모집단위만 잇는다(814). 새 규칙에서 못 맞추게 된 옛 연결 행은 지우지
    못해 남는다.
    """
    with conn.cursor(row_factory=dict_row) as cur:
        found = _find_linkable_version(cur, notice_version_id)
        if found is None or found[0]["rule_revision"] is None:
            return None
        version, complexes, supply = found
        unit_only = version["agency"] in _UNIT_ONLY_AGENCIES
        summary = ComplexLinkSummary(notice_version_id)
        scope = (version["pk"], version["rule_revision"])
        if unit_only:
            _build_unit_links(cur, scope, complexes, summary, any_kind=version["agency"] == "SH")
        else:
            summary.keys_filled = _update_changed_keys(cur, supply, apply=apply)
            unit_complex = _build_unit_links(cur, scope, complexes, summary)
            _build_house_type_links(cur, scope, complexes, supply, unit_complex, summary)
            _build_floor_plan_keys(cur, version["pk"], complexes, supply, summary)
        if apply:
            _save_links(cur, summary)
            _save_floor_plan_keys(cur, summary)
    return summary


def save_floor_plan_keys(
    conn: psycopg.Connection, notice_version_id: str
) -> ComplexLinkSummary | None:
    """공고 버전 평면도 문서의 주택형 키만 채운다(799). LH 공고가 아니거나 단지가 없으면 None.

    배치는 단지 연결을 저장한 뒤에 평면도를 더한다. 그래서 평면도를 더한 뒤 따로 부른다.
    """
    with conn.cursor(row_factory=dict_row) as cur:
        found = _find_linkable_version(cur, notice_version_id)
        if found is None or found[0]["agency"] != "LH":
            return None
        version, complexes, supply = found
        summary = ComplexLinkSummary(notice_version_id)
        _build_floor_plan_keys(cur, version["pk"], complexes, supply, summary)
        _save_floor_plan_keys(cur, summary)
    return summary


def _find_linkable_version(
    cur: psycopg.Cursor[dict], notice_version_id: str
) -> tuple[dict, list[dict], dict[int, list[_StoredSupply]]] | None:
    """공고 버전 행(pk·rule_revision·agency), 단지 목록, 단지별 공급 주택형.

    LH·SH·GH가 아니거나 단지가 없으면 None. SH·GH는 공급 주택형이 비어 있다.
    """
    cur.execute(
        """
        SELECT v.notice_version_id AS pk, v.rule_revision, n.agency
        FROM notice_version v JOIN notice n ON n.notice_id = v.notice_id
        WHERE v.source_notice_version_id = %s
        """,
        (notice_version_id,),
    )
    version = cur.fetchone()
    if version is None or version["agency"] not in {"LH", *_UNIT_ONLY_AGENCIES}:
        return None
    cur.execute(
        "SELECT notice_complex_id, name FROM notice_complex WHERE notice_version_id = %s"
        " ORDER BY complex_order",
        (version["pk"],),
    )
    complexes = cur.fetchall()
    if not complexes:
        return None
    supply = _list_supply_house_types(cur, [c["notice_complex_id"] for c in complexes])
    return version, complexes, supply


@dataclass(frozen=True)
class _StoredSupply:
    """공급 주택형 행 하나. `stored_key`는 DB에 있는 키, `house.key`는 지금 규칙의 키."""

    row_id: int
    house: SupplyHouseType
    stored_key: str | None


def _list_supply_house_types(
    cur: psycopg.Cursor[dict], complex_ids: list[int]
) -> dict[int, list[_StoredSupply]]:
    """단지 id → 공급 주택형 행. 다시 받을 때 남은 옛 행은 뺀다.

    키는 지금 규칙으로 다시 만든다. 만들 수 없으면 저장된 키를 쓴다.
    """
    cur.execute(
        f"""
        SELECT t.notice_complex_house_type_id AS id, t.notice_complex_id, t.house_type,
               t.exclusive_area, t.house_type_key
        FROM notice_complex_house_type t
        JOIN (SELECT notice_complex_id, max(collected_at) AS latest
              FROM notice_complex_house_type WHERE notice_complex_id = ANY(%s)
              GROUP BY notice_complex_id) m ON m.notice_complex_id = t.notice_complex_id
        WHERE t.collected_at >= m.latest - interval '{_STALE_HOUSE_TYPE}'
        ORDER BY t.notice_complex_id, t.row_order
        """,
        (complex_ids,),
    )
    result: dict[int, list[_StoredSupply]] = {}
    for row in cur.fetchall():
        area = float(row["exclusive_area"]) if row["exclusive_area"] is not None else None
        key = build_house_type_key(row["house_type"]) or row["house_type_key"]
        house = SupplyHouseType(row["house_type"], area, key)
        stored = _StoredSupply(row["id"], house, row["house_type_key"])
        result.setdefault(row["notice_complex_id"], []).append(stored)
    return result


def _list_houses(supply: dict[int, list[_StoredSupply]], complex_id: int) -> list[SupplyHouseType]:
    return [row.house for row in supply.get(complex_id, [])]


def _update_changed_keys(
    cur: psycopg.Cursor[dict], supply: dict[int, list[_StoredSupply]], *, apply: bool
) -> int:
    """비었거나(784 전 저장) 지금 규칙과 다른(799 범위 표기) 공급 주택형 키를 고쳐 쓴다.

    고친 행 수를 낸다. `apply`가 아니면 세기만 한다.
    """
    changed = 0
    for rows in supply.values():
        for row in rows:
            if row.house.key and row.house.key != row.stored_key:
                if apply:
                    cur.execute(
                        "UPDATE notice_complex_house_type SET house_type_key = %s"
                        " WHERE notice_complex_house_type_id = %s",
                        (row.house.key, row.row_id),
                    )
                changed += 1
    return changed


def _build_unit_links(
    cur: psycopg.Cursor[dict],
    scope: tuple[int, int],
    complexes: list[dict],
    summary: ComplexLinkSummary,
    *,
    any_kind: bool = False,
) -> dict[int, int]:
    """단지형 모집단위를 단지에 맞춘다. 돌려주는 값은 모집단위 id → 단지 id.

    `any_kind`면 모집단위 종류와 상관없이 맞춘다(SH 주택 묶음, 814).
    """
    cur.execute(
        "SELECT recruit_unit_id, name, unit_kind FROM recruitment_unit"
        " WHERE notice_version_id = %s AND rule_revision = %s ORDER BY recruit_unit_id",
        scope,
    )
    units = [UnitRow(u["recruit_unit_id"], u["name"], u["unit_kind"]) for u in cur.fetchall()]
    linked: dict[int, int] = {}
    names = [c["name"] for c in complexes]
    for unit_id, index, method in match_unit_complexes(units, names, any_kind=any_kind):
        if index is None or method is None:
            summary.units["UNMATCHED"] += 1
            continue
        complex_row = complexes[index]
        linked[unit_id] = complex_row["notice_complex_id"]
        summary.units[method] += 1
        summary.unit_links.append(
            (unit_id, complex_row["notice_complex_id"], method, complex_row["name"])
        )
    return linked


def _build_house_type_links(
    cur: psycopg.Cursor[dict],
    scope: tuple[int, int],
    complexes: list[dict],
    supply: dict[int, list[_StoredSupply]],
    unit_complex: dict[int, int],
    summary: ComplexLinkSummary,
) -> None:
    """배정·임대조건 행의 주택형을 공급 주택형 키에 맞춘다.

    - 모집단위가 단지에 이어졌으면 그 단지에서만 찾는다.
    - 모집단위가 없으면(공고 전체 행) 그 주택형이 있는 단지마다 잇는다.
    - 모집단위가 있는데 단지를 못 맞췄으면, 주택형이 맞는 단지가 하나일 때만 잇는다.
    """
    cur.execute(
        """
        SELECT 'ALLOCATION' AS kind, supply_allocation_id AS id, recruit_unit_id, house_type
        FROM supply_allocation
        WHERE notice_version_id = %s AND rule_revision = %s AND house_type IS NOT NULL
        UNION ALL
        SELECT 'RENT', rent_condition_id, recruit_unit_id, payload_json->>'house_type'
        FROM rental_terms
        WHERE notice_version_id = %s AND rule_revision = %s
          AND payload_json->>'house_type' IS NOT NULL
        ORDER BY 1, 2
        """,
        (*scope, *scope),
    )
    complex_ids = [c["notice_complex_id"] for c in complexes]
    rows = [
        HouseTypeRow(r["kind"], r["id"], r["recruit_unit_id"], r["house_type"])
        for r in cur.fetchall()
    ]
    houses = {complex_id: _list_houses(supply, complex_id) for complex_id in complex_ids}
    for row, matches in match_house_type_rows(rows, complex_ids, houses, unit_complex):
        if not matches:
            summary.house_types[f"{row.kind}_UNMATCHED"] += 1
            continue
        for complex_id, keys, method in matches:
            summary.house_types[f"{row.kind}_{method}"] += 1
            summary.house_type_links.append(
                (row.kind, row.row_id, complex_id, ",".join(keys), method)
            )


def _build_floor_plan_keys(
    cur: psycopg.Cursor[dict],
    version_pk: int,
    complexes: list[dict],
    supply: dict[int, list[_StoredSupply]],
    summary: ComplexLinkSummary,
) -> None:
    """평면도 문서 주택형을 공급 주택형 키에 맞춘다. 키가 바뀐 문서만 `floor_plan_keys`에 둔다.

    - 평면도 단지명(783 `complex_name`)이 단지 이름과 글자까지 같으면 그 단지에서만 찾는다.
    - 단지를 모르면 공고 모든 단지에서 찾는다. 가장 강한 규칙으로 맞은 키가 하나일 때만 쓴다.
      동탄처럼 단지명이 없는 평면도 「16AS형」은 한 단지에서 글자가 같고(16AS), 다른 단지에서는
      정수만 같다(16A). 앞의 것을 쓴다.
    배정·임대조건 연결과 같은 `find_house_type_keys`라 화면이 같은 키로 맞출 수 있다.
    """
    cur.execute(
        """
        SELECT document_id, payload_json->>'house_type' AS house_type,
               payload_json->>'complex_name' AS complex_name,
               payload_json->>%s AS house_type_key
        FROM notice_document
        WHERE notice_version_id = %s AND payload_json->>'source_category_label' = %s
        ORDER BY document_id
        """,
        (_FLOOR_PLAN_KEY, version_pk, FLOOR_PLAN_LABEL),
    )
    by_name = {c["name"]: c["notice_complex_id"] for c in complexes if c["name"]}
    complex_ids = [c["notice_complex_id"] for c in complexes]
    for plan in cur.fetchall():
        key = None
        if plan["house_type"]:
            named = by_name.get(plan["complex_name"]) if plan["complex_name"] else None
            targets = [named] if named is not None else complex_ids
            matches: list[tuple[str, HouseTypeMatchMethod]] = []
            for complex_id in targets:
                houses = _list_houses(supply, complex_id)
                found = find_house_type_keys(plan["house_type"], houses) if houses else None
                if found is not None:
                    matches.append((",".join(found[0]), found[1]))
            if matches:
                strongest = min(_METHOD_ORDER.index(method) for _, method in matches)
                keys = {k for k, method in matches if _METHOD_ORDER.index(method) == strongest}
                key = keys.pop() if len(keys) == 1 else None
        summary.floor_plans["KEYED" if key else "UNMATCHED"] += 1
        if key != plan["house_type_key"]:
            summary.floor_plan_keys.append((plan["document_id"], key))


def _save_floor_plan_keys(cur: psycopg.Cursor[dict], summary: ComplexLinkSummary) -> None:
    for document_id, key in summary.floor_plan_keys:
        if key is None:
            cur.execute(
                "UPDATE notice_document SET payload_json = payload_json - %s"
                " WHERE document_id = %s",
                (_FLOOR_PLAN_KEY, document_id),
            )
        else:
            cur.execute(
                "UPDATE notice_document SET payload_json = payload_json || %s"
                " WHERE document_id = %s",
                (Jsonb({_FLOOR_PLAN_KEY: key}), document_id),
            )


def _save_links(cur: psycopg.Cursor[dict], summary: ComplexLinkSummary) -> None:
    for unit_id, complex_id, method, name in summary.unit_links:
        cur.execute(
            """
            INSERT INTO recruitment_unit_complex_link
                (recruit_unit_id, notice_complex_id, match_method, complex_name)
            VALUES (%s, %s, %s, %s)
            ON CONFLICT (recruit_unit_id) DO UPDATE SET
                notice_complex_id = EXCLUDED.notice_complex_id,
                match_method = EXCLUDED.match_method,
                complex_name = EXCLUDED.complex_name,
                linked_at = clock_timestamp()
            """,
            (unit_id, complex_id, str(method), name or ""),
        )
    for kind, row_id, complex_id, key, method in summary.house_type_links:
        allocation_id = row_id if kind == "ALLOCATION" else None
        rent_id = row_id if kind == "RENT" else None
        cur.execute(
            """
            INSERT INTO house_type_complex_link
                (supply_allocation_id, rent_condition_id, notice_complex_id, house_type_key,
                 match_method)
            VALUES (%s, %s, %s, %s, %s)
            ON CONFLICT (supply_allocation_id, rent_condition_id, notice_complex_id) DO UPDATE SET
                house_type_key = EXCLUDED.house_type_key,
                match_method = EXCLUDED.match_method,
                linked_at = clock_timestamp()
            """,
            (allocation_id, rent_id, complex_id, key[:64], str(method)),
        )

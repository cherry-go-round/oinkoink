"""공고 주소 → 모집단위 시·도·시·군(492). LLM 없이 원문 표와 줄을 읽는다.

모집단위는 임대조건 표만 보고 만들어져 `sido`·`sigungu`가 비는 일이 많다(공주 국민임대). 그러면
DB 지역 연결(`housing.link_recruitment_unit_regions`)이 UNKNOWN이 되어 지역 필터에 걸리지 않고,
판정의 근무지 계산(`judgment/derived.py`)도 근거가 없다. 주소는 원문에 정해진 꼴로 있어
코드로 읽는다.

1. 단지 위치 표: 머리글에 단지명 칸과 위치·소재지·주소 칸이 있는 표의 같은 단지 행 주소.
2. 건설위치 줄: 단지형 모집단위가 하나뿐이고 「건설위치 : 주소」 꼴 줄이 한 주소만 가리킬 때.
3. 시·도 보충: 시·군만 있으면 본문의 「시·도 그 시·군」이 한 시·도만 가리킬 때.
   이름이 겹치기 쉬운 「~구」는 하지 않는다.

- 시·도는 정식 이름으로 쓴다. 판정이 사용자 근무지(정식 이름)와 글자로 비교한다.
- 빈 칸만 채운다. 이미 있는 값이 원문과 다르면 바꾸지 않고 표시만 남긴다.
- natural_key는 바꾸지 않는다. 차수 사이 모집단위 키가 흔들리지 않게 한다.
- 못 정하면 비워 두고 표시를 남긴다. 추측하지 않는다.
"""

from __future__ import annotations

import re
from collections.abc import Sequence
from dataclasses import dataclass, field

from oinkoink_ai.extract.bundles import SourceDocument
from oinkoink_ai.parse.tables import build_grid, build_header_labels
from oinkoink_ai.schema.codes import RecruitUnitKind
from oinkoink_ai.schema.models import RecruitUnit

# 정식 이름 → 원문에 쓰이는 다른 이름
_SIDO_NAMES: dict[str, tuple[str, ...]] = {
    "서울특별시": ("서울", "서울시"),
    "부산광역시": ("부산", "부산시"),
    "대구광역시": ("대구", "대구시"),
    "인천광역시": ("인천", "인천시"),
    "광주광역시": ("광주",),
    "대전광역시": ("대전", "대전시"),
    "울산광역시": ("울산", "울산시"),
    "세종특별자치시": ("세종", "세종시"),
    "경기도": ("경기",),
    "강원특별자치도": ("강원", "강원도"),
    "충청북도": ("충북",),
    "충청남도": ("충남",),
    "전북특별자치도": ("전북", "전라북도"),
    "전라남도": ("전남",),
    "경상북도": ("경북",),
    "경상남도": ("경남",),
    "제주특별자치도": ("제주", "제주도"),
}
_SIDO = {name: full for full, names in _SIDO_NAMES.items() for name in (full, *names)}
_SPACE = re.compile(r"\s+")
_COMPLEX_LABEL = re.compile(r"단지명|^단지$")
_PLACE_LABEL = re.compile(r"위치|소재지|주소")
_PLACE_VALUE = re.compile(
    r"(?:건설|단지)\s*위\s*치\s*[:：]\s*([^\n|]+)|소\s*재\s*지\s*[:：]\s*([^\n|]+)"
)
_SIGUNGU = re.compile(r"\S+[시군구]$")


@dataclass(frozen=True)
class _Place:
    sido: str
    sigungu: str | None
    clause_id: str


@dataclass
class UnitLocations:
    recruit_units: list[RecruitUnit]
    marks: list[str] = field(default_factory=list)


def set_unit_locations(
    sources: Sequence[SourceDocument], recruit_units: Sequence[RecruitUnit]
) -> UnitLocations:
    """원문 주소로 모집단위의 빈 `sido`·`sigungu`를 채운다."""
    result = UnitLocations(recruit_units=[])
    rows = _list_table_places(sources)
    lines = _list_line_places(sources)
    complex_count = sum(1 for u in recruit_units if u.unit_kind == RecruitUnitKind.COMPLEX)
    for unit in recruit_units:
        place = _find_place(unit, rows, lines, complex_count, sources, result)
        result.recruit_units.append(_set_place(unit, place, result) if place else unit)
    return result


def _find_place(
    unit: RecruitUnit,
    rows: list[tuple[str, _Place]],
    lines: list[_Place],
    complex_count: int,
    sources: Sequence[SourceDocument],
    result: UnitLocations,
) -> _Place | None:
    if unit.sido and unit.sigungu:
        return None
    name = _normalize(unit.name)
    matched = [place for row_name, place in rows if row_name == name]
    if not matched:
        matched = [p for n, p in rows if n and name and (n in name or name in n)]
    if matched:
        return _find_one_place(unit, matched, "표", result)
    if unit.unit_kind == RecruitUnitKind.COMPLEX and complex_count == 1 and lines:
        return _find_one_place(unit, lines, "건설위치", result)
    if unit.sigungu and not unit.sido:
        return _find_sido(unit, sources, result)
    return None


def _find_one_place(
    unit: RecruitUnit, places: list[_Place], source: str, result: UnitLocations
) -> _Place | None:
    found = {(p.sido, p.sigungu) for p in places}
    if len(found) != 1:
        result.marks.append(f"P6b 지역 여럿({source}): {unit.recruit_unit_id} {sorted(found)}")
        return None
    return places[0]


def _find_sido(
    unit: RecruitUnit, sources: Sequence[SourceDocument], result: UnitLocations
) -> _Place | None:
    sigungu = (unit.sigungu or "").strip()
    if not sigungu or sigungu.endswith("구"):
        return None
    pattern = re.compile(rf"(\S+)\s+{re.escape(sigungu)}(?![가-힣])")
    found: dict[str, str] = {}
    for source in sources:
        for clause in source.clauses:
            for match in pattern.finditer(clause.text):
                full = _SIDO.get(match.group(1))
                if full is not None:
                    found.setdefault(full, clause.clause_id)
    if len(found) != 1:
        if found:
            result.marks.append(f"P6b 시·도 여럿: {unit.recruit_unit_id} {sorted(found)}")
        return None
    sido, clause_id = next(iter(found.items()))
    return _Place(sido=sido, sigungu=sigungu, clause_id=clause_id)


def _set_place(unit: RecruitUnit, place: _Place, result: UnitLocations) -> RecruitUnit:
    if unit.sido and _SIDO.get(unit.sido.strip(), unit.sido.strip()) != place.sido:
        result.marks.append(f"P6b 시·도 다름: {unit.recruit_unit_id} {unit.sido} ≠ {place.sido}")
        return unit
    if unit.sigungu and place.sigungu and _normalize(unit.sigungu) != _normalize(place.sigungu):
        result.marks.append(
            f"P6b 시·군·구 다름: {unit.recruit_unit_id} {unit.sigungu} ≠ {place.sigungu}"
        )
        return unit
    update = {
        "sido": unit.sido or place.sido,
        "sigungu": unit.sigungu or place.sigungu,
        "evidence_clause_ids": list(dict.fromkeys([*unit.evidence_clause_ids, place.clause_id])),
    }
    result.marks.append(
        f"P6b 지역 채움: {unit.recruit_unit_id} {update['sido']} {update['sigungu'] or ''}".rstrip()
    )
    return unit.model_copy(update=update)


def _list_table_places(sources: Sequence[SourceDocument]) -> list[tuple[str, _Place]]:
    """(단지명, 주소) 행. 단지명은 공백을 지운 글자다."""
    places: list[tuple[str, _Place]] = []
    for source in sources:
        for clause in source.clauses:
            extra = source.extras.get(clause.clause_id)
            if extra is not None and extra.html:
                places += _read_table(clause.clause_id, extra.html)
    return places


def _read_table(clause_id: str, html: str) -> list[tuple[str, _Place]]:
    grid = build_grid(html)
    labels = [_normalize(label) for label in build_header_labels(grid)]
    names = [i for i, label in enumerate(labels) if _COMPLEX_LABEL.search(label)]
    spots = [i for i, label in enumerate(labels) if _PLACE_LABEL.search(label)]
    if len(names) != 1 or len(spots) != 1:
        return []
    has_head = any(r.is_head for r in grid)
    places: list[tuple[str, _Place]] = []
    for position, row in enumerate(grid):
        if row.is_head or (not has_head and position == 0) or len(row.cells) != len(labels):
            continue
        place = _read_address(row.cells[spots[0]], clause_id)
        if place is not None:
            places.append((_normalize(row.cells[names[0]]), place))
    return places


def _list_line_places(sources: Sequence[SourceDocument]) -> list[_Place]:
    places: list[_Place] = []
    for source in sources:
        for clause in source.clauses:
            extra = source.extras.get(clause.clause_id)
            if extra is not None and extra.html:  # 표는 단지 위치 표에서 읽는다
                continue
            for match in _PLACE_VALUE.finditer(clause.text):
                place = _read_address(match.group(1) or match.group(2), clause.clause_id)
                if place is not None:
                    places.append(place)
    return places


def _read_address(text: str, clause_id: str) -> _Place | None:
    """「충남 공주시 관골2길 24-5」 → (충청남도, 공주시). 시·도로 시작하지 않으면 None."""
    words = text.split()
    if not words or words[0] not in _SIDO:
        return None
    sigungu = words[1] if len(words) > 1 and _SIGUNGU.fullmatch(words[1]) else None
    return _Place(sido=_SIDO[words[0]], sigungu=sigungu, clause_id=clause_id)


def _normalize(text: str) -> str:
    return _SPACE.sub("", text)

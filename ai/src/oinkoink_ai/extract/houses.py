"""주택목록 시트 행 → 주택(285). LLM 없이 머리글로 읽는다.

- 호별형 공고만 주택을 만든다. 단지형은 모집단위가 단지이고, 물색형은 주택을 정해 두지 않는다.
- 주소가 있거나 첫 칸이 번호인 행만 주택이다. 합계·안내 행은 조항으로만 남는다.
- 일부 칸을 못 읽어도 행을 남기고 UNRESOLVED로 둔다(3.2 P31).
- 모집단위가 1개면 전부 거기로 잇는다. 여러 개면 주택군·자치구 값이 하나에만 맞을 때 잇는다.
  `House.recruit_unit_id`가 필수라 못 이은 행은 저장하지 않고 처리 기록에 남긴다.
"""

from __future__ import annotations

import re
from collections import Counter
from collections.abc import Sequence
from dataclasses import dataclass, field

from oinkoink_ai.extract.bundles import SourceDocument
from oinkoink_ai.parse.sheet import ADDRESS_HEADERS, AREA_HEADERS, HO_HEADERS, normalize_header
from oinkoink_ai.schema.codes import DocumentKind, FailureReason, SupplyFrame, ValidationStatus
from oinkoink_ai.schema.models import Clause, House, RecruitUnit

_BUILDING_HEADERS = frozenset({"주택명", "건물명", "단지명"})
_DONG_HEADERS = frozenset({"동"})
_NUMBER_HEADERS = frozenset({"번호", "순번", "연번", "주택연번"})
_GROUP_HEADERS = frozenset({"주택군", "모집단위", "시군구", "자치구", "지역", "지자체"})
_AREA_NOISE = re.compile(r"[,\s]|㎡|m2", re.IGNORECASE)


@dataclass
class HouseBuild:
    houses: list[House] = field(default_factory=list)
    unmatched_clause_ids: list[str] = field(default_factory=list)
    not_unit_rows: int = 0  # 호별형이 아니라 주택을 만들지 않은 행 수


def build_houses(
    sources: Sequence[SourceDocument],
    units: Sequence[RecruitUnit],
    supply_frame: SupplyFrame,
    notice_version_id: str,
    *,
    rule_revision: int = 0,
) -> HouseBuild:
    """주택목록 문서들의 행에서 주택을 만들고 모집단위에 잇는다."""
    result = HouseBuild()
    keys: Counter[str] = Counter()
    for source in sources:
        if source.document_kind != DocumentKind.HOUSE_LIST:
            continue
        for clause in source.clauses:
            cells = source.extras[clause.clause_id].sheet_cells or ()
            if not _is_house_row(cells):
                continue
            if supply_frame != SupplyFrame.UNIT:
                result.not_unit_rows += 1
                continue
            unit = _find_unit(cells, units)
            if unit is None:
                result.unmatched_clause_ids.append(clause.clause_id)
                continue
            house = _build_house(clause, cells, unit, notice_version_id, keys)
            result.houses.append(house.model_copy(update={"rule_revision": rule_revision}))
    return result


def _build_house(
    clause: Clause,
    cells: Sequence[tuple[str, str]],
    unit: RecruitUnit,
    notice_version_id: str,
    keys: Counter[str],
) -> House:
    address = _find_value(cells, ADDRESS_HEADERS)
    dong = _find_value(cells, _DONG_HEADERS)
    ho = _find_value(cells, HO_HEADERS)
    area_text = _find_value(cells, AREA_HEADERS)
    area = _parse_area(area_text)
    is_invalid = not address or not (dong or ho) or (area_text is not None and area is None)
    natural_key = f"{address or '-'}|{dong or '-'}|{ho or '-'}"
    keys[natural_key] += 1
    if keys[natural_key] > 1:  # 같은 주소·동·호가 두 번 실린 파일
        natural_key = f"{natural_key}|{clause.row_index}"
    return House(
        house_id=f"HO-{clause.clause_id.removeprefix('C-')}",
        notice_version_id=notice_version_id,
        recruit_unit_id=unit.recruit_unit_id,
        address=address or "",
        building_name=_find_value(cells, _BUILDING_HEADERS),
        dong=dong,
        ho=ho,
        exclusive_area_m2=area,
        validation_status=ValidationStatus.UNRESOLVED if is_invalid else ValidationStatus.PASSED,
        failure_reasons=[FailureReason.SCHEMA_INVALID] if is_invalid else None,
        evidence_clause_ids=[clause.clause_id],
        natural_key=natural_key,
    )


def _is_house_row(cells: Sequence[tuple[str, str]]) -> bool:
    if _find_value(cells, ADDRESS_HEADERS):
        return True
    number = _find_value(cells, _NUMBER_HEADERS)
    return number is not None and number.isdigit()


def _find_unit(
    cells: Sequence[tuple[str, str]], units: Sequence[RecruitUnit]
) -> RecruitUnit | None:
    if len(units) == 1:
        return units[0]
    groups = [
        normalize_header(value)
        for header, value in cells
        if normalize_header(header) in _GROUP_HEADERS
    ]
    matched = [unit for unit in units if any(_matches_unit(group, unit) for group in groups)]
    return matched[0] if len(matched) == 1 else None


def _matches_unit(group: str, unit: RecruitUnit) -> bool:
    if len(group) < 2:
        return False
    name = normalize_header(unit.name)
    places = (normalize_header(p) for p in (unit.sigungu, unit.gu) if p)
    return group == name or group in name or name in group or group in places


def _find_value(cells: Sequence[tuple[str, str]], headers: frozenset[str]) -> str | None:
    return next((value for header, value in cells if normalize_header(header) in headers), None)


def _parse_area(text: str | None) -> float | None:
    if text is None:
        return None
    try:
        return float(_AREA_NOISE.sub("", text))
    except ValueError:
        return None

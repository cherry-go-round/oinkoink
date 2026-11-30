"""모집 대상 표 → 전용면적·모집호수(394). LLM 없이 표 칸을 읽는다.

공고의 "모집대상 주택" 표는 안내로 분류되어 데이터 묶음에 들어가지 않는 일이 많고, 데이터 출력은
grammar 크기 제한에 닿아 칸을 더할 수 없다. 값이 정해진 칸에 있는 숫자라 코드로 읽는다.

- 조항 분류와 상관없이 머리글에 주택형 칸과 값 칸이 함께 있는 표만 읽는다.
- 전용면적: 같은 단지·주택형 행의 값이 하나로 정해질 때만 임대조건에 넣는다.
- 머리글에 「면적」이 있는데 주거전용 칸을 하나로 못 찾으면(Upstage가 머리글을 뭉갬, 정선
  「예 비 주거 자 전용」) 행마다 합계 검산으로 찾는다: 연속한 숫자 칸 중 앞 칸들의 합이 마지막
  칸(합계)과 같으면 첫 칸이 주거전용이다(496). 이때 머리글과 칸 수가 달라도 면적 칸보다 왼쪽의
  주택형·단지명 칸은 어긋나지 않아 읽는다. 호수는 칸 수가 맞는 행만 센다.
- 모집호수: 공급 배정이 없는 공고만 모집 구분에 넣는다. BE가 모집 구분 값을 공급 배정보다 먼저
  읽고, 공급 배정이 있으면 이미 호수를 셀 수 있다. rowspan으로 여러 행이 나눠 쓰는 칸은 한 번만
  센다.
- 못 맞추면 비워 두고 표시를 남긴다. 추측하지 않는다.
- 쪽을 넘어 이어진 표는 첫 블록의 머리글로 뒤 블록까지 읽는다(514). 근거는 그 행이 있는 블록이다.
  행 조항이 없는 뒤 블록도 머리행이 없고 열 수가 앞 표와 같으면(사이에 제목 없음) 잇는다(684).
  쪽을 넘는 rowspan으로 단지 칸이 비면 앞 행의 단지를 쓴다.
- 공급 배정(684, `build_table_allocations`): 공급 배정이 하나도 없는 공고만, 공급형·공급대상·모집
  인원 칸이 함께 있는 표에서 만든다. 공급대상의 계층마다 원문 표기가 같은 경로를 찾고, 계층이
  여럿이면 같은 묶음 id(통합 추첨, P33)와 그 행의 모집 인원을 쓴다. 경로·모집단위를 하나로 못
  찾으면 만들지 않고 표시를 남긴다.
- 공급대상 칸이 없는 표(879, 국민임대 「단지명 | 주택형 | … | 건설 호수 | 대기중인 예비자수 | 모집할
  예비자수」): 공급대상 칸으로 배정을 하나도 못 만들었으면 주택형·모집호수 칸으로 행마다 만든다.
  경로가 하나면 그 경로, 여럿이면 모든 경로가 같은 묶음 id로 나눠 쓴다(P33). 예비자 칸이면 예비
  호수도 같은 값이다(878). 여러 행이 나눠 쓰는 호수 칸(rowspan)은 같은 묶음 id로 잇는다. 머리글에
  합계가 적혀 있으면(「모집할 예비자수 (70)」) 행 합이 같을 때만 만든다(칸이 어긋나 행이 빠진 표).
  단지는 이름으로 맞추고, 표에 단지가 하나뿐이고 모집단위도 하나면 그 모집단위다.
"""

from __future__ import annotations

import re
from collections.abc import Sequence
from dataclasses import dataclass, field

from oinkoink_ai.extract.bundles import SourceDocument
from oinkoink_ai.parse.tables import (
    GridRow,
    build_grid,
    build_header_labels,
    is_narrow_continuation,
    pad_narrow_rows,
)
from oinkoink_ai.schema.codes import LocatorKind, RentAttachKind
from oinkoink_ai.schema.models import (
    ApplyTrack,
    RecruitGroup,
    RecruitUnit,
    RentCondition,
    SupplyAllocation,
)

_SPACE = re.compile(r"\s+")
_TYPE_LABEL = re.compile(r"주택형|공급형|공급유형|주택구분|청약구분")
_AREA_LABEL = re.compile(r"주거전용|전용면적")
_COUNT_LABEL = re.compile(r"모집할예비자수|모집할입주자수|금회모집호수|모집호수|공급호수")
_COUNT_TOTAL_LABEL = re.compile(r"(?:모집호수|공급호수)계$")
# 공급 배정(684): 공급대상 칸과 그 행의 모집 인원 칸
_TARGET_LABEL = re.compile(r"공급대상|공급계층|신청대상")
_RECRUIT_LABEL = re.compile(r"^(?:모집인원|금회모집호수|모집호수|공급호수)$")
_TARGET_SPLIT = re.compile(r"[\s,]+")
# 머리글에 적힌 합계(「모집할 예비자수 (70)」, 879)
_STATED_TOTAL = re.compile(r"\((\d[\d,]*)\)")
_WAITLIST_LABEL = "예비자"
# 표의 계층 표기 → 경로 원문 표기(빈칸을 지운 값)
_TARGET_ALIASES = {"산단근로자": "산업단지근로자"}
_AREA_VALUE = re.compile(r"\d{1,3}(?:\.\d+)?")
_COUNT_VALUE = re.compile(r"\d[\d,]*")
_NO_COUNT = frozenset({"", "-", "–", "－"})
_HOUSE_TYPE_SPLIT = re.compile(r"[\s,·/]+")
_PARENTHESES = re.compile(r"\([^)]*\)")
_MIN_AREA = 5.0
_MAX_AREA = 300.0
_AREA_HEAD = "면적"
# 합계 검산(496): 면적 칸은 주거전용·주거공용·기타공용(·주차장)·합계. 반올림 오차를 둔다
_SUM_PARTS = range(3, 7)
_SUM_TOLERANCE = 0.011
_SUM_MIN_DECIMALS = 2  # 호수 칸(「8 · 8 · 16」)은 정수라 걸리지 않는다
_SUM_NUMBER = re.compile(r"\d{1,4}(?:\.\d+)?")


@dataclass
class UnitTableValues:
    rent_conditions: list[RentCondition]
    recruit_groups: list[RecruitGroup]
    marks: list[str] = field(default_factory=list)


@dataclass(frozen=True)
class _Row:
    clause_id: str
    complex_name: str | None
    house_types: frozenset[str]
    area: float | None
    count: int | None  # 이 행이 시작한 칸만 더한 값. 칸을 읽지 못하면 None
    aligned: bool = True  # 칸 수가 머리글과 같다. 아니면 호수를 세지 않는다(496)
    house_type: str = ""  # 공급형 칸 원문(공급 배정의 house_type, 684)
    targets: tuple[str, ...] = ()  # 공급대상 칸의 계층(684)
    recruit: int | None = None  # 그 행의 모집 인원(684)
    table_id: str = ""  # 표 첫 블록의 조항 id(879)
    count_shared: bool = False  # 호수 칸을 앞 행과 나눠 씀(rowspan, 879)
    waitlist: bool = False  # 호수 칸이 예비자 칸(879)
    stated_total: int | None = None  # 머리글에 적힌 호수 합계(879)


def set_unit_table_values(
    sources: Sequence[SourceDocument],
    rent_conditions: Sequence[RentCondition],
    recruit_groups: Sequence[RecruitGroup],
    recruit_units: Sequence[RecruitUnit],
    supply_allocations: Sequence[SupplyAllocation],
) -> UnitTableValues:
    """표에서 읽은 전용면적·모집호수를 임대조건·모집 구분에 넣는다."""
    rows = _list_rows(sources)
    names = {u.recruit_unit_id: _normalize(u.name) for u in recruit_units}
    result = UnitTableValues(rent_conditions=[], recruit_groups=list(recruit_groups))
    result.rent_conditions = [_set_area(rent, rows, names, result) for rent in rent_conditions]
    if not supply_allocations:
        result.recruit_groups = _set_total_units(recruit_groups, rows, result)
    return result


@dataclass
class TableAllocations:
    supply_allocations: list[SupplyAllocation]
    marks: list[str] = field(default_factory=list)


def build_table_allocations(
    sources: Sequence[SourceDocument],
    recruit_units: Sequence[RecruitUnit],
    apply_tracks: Sequence[ApplyTrack],
    supply_allocations: Sequence[SupplyAllocation],
) -> TableAllocations:
    """모집대상 표의 공급대상·모집 인원으로 공급 배정을 만든다(684). 배정이 이미 있으면 그대로."""
    result = TableAllocations(supply_allocations=list(supply_allocations))
    if supply_allocations or not recruit_units or not apply_tracks:
        return result
    tracks: dict[str, list[ApplyTrack]] = {}
    for track in apply_tracks:
        tracks.setdefault(_normalize(track.source_label), []).append(track)
    seen: set[str] = set()
    for row in _list_rows(sources):
        if not row.targets or not row.recruit or not row.house_type:
            continue
        units = [u for u in recruit_units if _is_same_complex(row.complex_name, _normalize(u.name))]
        if not units or row.complex_name is None:
            result.marks.append(f"P6b 배정 모집단위 없음: {row.clause_id} {row.complex_name}")
            continue
        if len(units) > 1:
            names = sorted(u.name for u in units)
            result.marks.append(
                f"P6b 배정 모집단위 여럿: {row.clause_id} {row.complex_name} {names}"
            )
        matched = [tracks.get(_find_target_label(t), []) for t in row.targets]
        if any(len(found) != 1 for found in matched):
            result.marks.append(
                f"P6b 배정 경로 못 맞춤: {row.clause_id} {row.house_type} {row.targets}"
            )
            continue
        prefix = row.clause_id.split("-")[1]
        n = len(result.supply_allocations) + 1
        # 계층이 여럿(통합 추첨)이거나 같은 단지가 모집단위 여럿으로 잡혔으면 같은 물량이다(P33)
        shared = len(matched) > 1 or len(units) > 1
        group = f"AG-{prefix}-{n:03d}" if shared else None
        for unit in units:
            for (track,) in matched:
                key = f"{unit.natural_key}|{row.house_type}|{track.natural_key}"
                if key in seen:
                    result.marks.append(f"P6b 배정 겹침: {row.clause_id} {key}")
                    continue
                seen.add(key)
                n = len(result.supply_allocations) + 1
                result.supply_allocations.append(
                    SupplyAllocation(
                        supply_allocation_id=f"SA-{prefix}-T{n:03d}",
                        notice_version_id=unit.notice_version_id,
                        recruit_unit_id=unit.recruit_unit_id,
                        house_type=row.house_type,
                        apply_track_id=track.apply_track_id,
                        units=row.recruit,
                        allocation_group_id=group,
                        evidence_clause_ids=[row.clause_id],
                        natural_key=key,
                    )
                )
    if not result.supply_allocations:
        _add_count_allocations(_list_rows(sources), recruit_units, apply_tracks, result)
    return result


def _add_count_allocations(
    rows: list[_Row],
    recruit_units: Sequence[RecruitUnit],
    apply_tracks: Sequence[ApplyTrack],
    result: TableAllocations,
) -> None:
    """공급대상 칸 없는 표의 주택형·모집호수 칸으로 배정을 만든다(879). 모든 경로가 나눠 쓴다."""
    rows = [r for r in rows if r.aligned and not r.targets and (r.count or r.count_shared)]
    tables: dict[str, list[_Row]] = {}
    for row in rows:
        tables.setdefault(row.table_id, []).append(row)
    keys = [(r.complex_name, r.house_types) for r in rows if not r.count_shared]
    if len(keys) != len(set(keys)):
        # 같은 단지·주택형이 여러 표에 나오면 요약표와 상세표일 수 있다(394 호수 겹침과 같음)
        result.marks.append("P6b 배정 표 겹침: 같은 단지·주택형 행이 둘 이상")
        return
    shared_tracks = len(apply_tracks) > 1
    for table_id, table in tables.items():
        stated = table[0].stated_total
        total = sum(r.count or 0 for r in table if not r.count_shared)
        if stated is not None and stated != total:
            result.marks.append(f"P6b 배정 표 합계 다름: {table_id} 머리글 {stated}, 행 합 {total}")
            continue
        complexes = {r.complex_name for r in table}
        for span in _split_count_spans(table):
            units = span[0].count or 0
            if units <= 0:
                continue
            prefix = span[0].clause_id.split("-")[1]
            group = None
            if len(span) > 1 or shared_tracks:
                group = f"AG-{prefix}-T{len(result.supply_allocations) + 1:03d}"
            for row in span:
                unit = _find_count_unit(row, complexes, recruit_units)
                if unit is None:
                    result.marks.append(
                        f"P6b 배정 모집단위 없음: {row.clause_id} {row.complex_name}"
                    )
                    continue
                for track in apply_tracks:
                    n = len(result.supply_allocations) + 1
                    result.supply_allocations.append(
                        SupplyAllocation(
                            supply_allocation_id=f"SA-{prefix}-T{n:03d}",
                            notice_version_id=unit.notice_version_id,
                            recruit_unit_id=unit.recruit_unit_id,
                            house_type=row.house_type,
                            apply_track_id=track.apply_track_id,
                            units=units,
                            waitlist_units=units if row.waitlist else None,
                            allocation_group_id=group,
                            evidence_clause_ids=[row.clause_id],
                            natural_key=f"{unit.natural_key}|{row.house_type}|{track.natural_key}",
                        )
                    )


def _split_count_spans(table: list[_Row]) -> list[list[_Row]]:
    """호수 칸을 나눠 쓰는 행 묶음. rowspan으로 앞 행의 칸을 쓰는 행은 앞 묶음에 붙는다."""
    spans: list[list[_Row]] = []
    for row in table:
        if row.count_shared and spans:
            spans[-1].append(row)
        elif not row.count_shared:
            spans.append([row])
    return spans


def _find_count_unit(
    row: _Row, complexes: set[str | None], recruit_units: Sequence[RecruitUnit]
) -> RecruitUnit | None:
    """표 행의 모집단위. 단지명으로 하나를 찾고, 표 단지가 하나이고 모집단위도 하나면 그것이다."""
    if row.complex_name is not None:
        found = [u for u in recruit_units if _is_same_complex(row.complex_name, _normalize(u.name))]
        if len(found) == 1:
            return found[0]
    if len(complexes) == 1 and len(recruit_units) == 1:
        return recruit_units[0]
    return None


def _find_target_label(target: str) -> str:
    label = _normalize(target)
    return _TARGET_ALIASES.get(label, label)


def _set_area(
    rent: RentCondition, rows: list[_Row], names: dict[str | None, str], result: UnitTableValues
) -> RentCondition:
    if rent.attach_kind == RentAttachKind.NOTICE or not rent.house_type:
        return rent
    if rent.exclusive_area_m2 is not None:
        return rent
    unit_name = names.get(rent.recruit_unit_id)
    matched: list[_Row] = []
    plain = _PARENTHESES.sub("", rent.house_type).strip()  # "51A(주거약자형 포함)"
    for house_type in _HOUSE_TYPE_SPLIT.split(plain):
        found = [
            r
            for r in rows
            if r.area is not None
            and _normalize(house_type) in r.house_types
            and _is_same_complex(r.complex_name, unit_name)
        ]
        if not found:
            result.marks.append(f"P6b 면적 없음: {rent.rent_condition_id} {rent.house_type}")
            return rent
        matched += found
    areas = {r.area for r in matched}
    if len(areas) != 1:
        result.marks.append(f"P6b 면적 여럿: {rent.rent_condition_id} {sorted(areas)}")
        return rent
    evidence = list(dict.fromkeys([*rent.evidence_clause_ids, *(r.clause_id for r in matched)]))
    return rent.model_copy(
        update={"exclusive_area_m2": areas.pop(), "evidence_clause_ids": evidence}
    )


def _set_total_units(
    groups: Sequence[RecruitGroup], rows: list[_Row], result: UnitTableValues
) -> list[RecruitGroup]:
    rows = [r for r in rows if r.aligned]
    counted = [r for r in rows if r.count is not None]
    if len(groups) != 1 or groups[0].total_units is not None or not counted:
        return list(groups)
    if any(r.count is None and r.clause_id in {c.clause_id for c in counted} for r in rows):
        result.marks.append("P6b 호수 못 읽음: 숫자가 아닌 칸이 있음")
        return list(groups)
    # 같은 단지·주택형이 여러 표에 나오면 요약표와 상세표일 수 있어 더하지 않는다
    tables: dict[tuple[str | None, frozenset[str]], str] = {}
    for row in counted:
        key = (row.complex_name, row.house_types)
        if tables.setdefault(key, row.clause_id) != row.clause_id:
            result.marks.append(f"P6b 호수 겹침: {row.clause_id}")
            return list(groups)
    total = sum(r.count or 0 for r in counted)
    if total <= 0:
        return list(groups)
    group = groups[0]
    evidence = list(dict.fromkeys([*group.evidence_clause_ids, *(r.clause_id for r in counted)]))
    return [group.model_copy(update={"total_units": total, "evidence_clause_ids": evidence})]


def _list_rows(sources: Sequence[SourceDocument]) -> list[_Row]:
    """표마다 행. 쪽을 넘어 이어진 표(행 조항의 table_index가 같은 블록들)는 함께 읽는다(514)."""
    rows: list[_Row] = []
    for source in sources:
        group_of = {
            c.parent_clause_id: c.table_index
            for c in source.clauses
            if c.locator_kind == LocatorKind.PDF_TABLE_ROW and c.parent_clause_id
        }
        tables: dict[int | str, list[tuple[str, list[GridRow]]]] = {}
        last_key: int | str | None = None
        joined: dict[int | str, int | str] = {}
        for clause in source.clauses:
            extra = source.extras.get(clause.clause_id)
            if extra is not None and extra.is_heading:
                last_key = None  # 제목을 넘어서는 잇지 않는다
            if extra is None or not extra.html:
                continue
            grid = build_grid(extra.html)
            key = group_of.get(clause.clause_id, clause.clause_id)
            key = joined.get(key, key)
            if (
                key not in tables
                and last_key is not None
                and _continues(grid, tables[last_key][-1][1])
            ):
                # 파싱이 다른 표로 잡은 이어짐 블록(684 동탄: table_index 5 → 6·7)
                joined[key] = last_key
                key = last_key
            tables.setdefault(key, []).append((clause.clause_id, grid))
            last_key = key
        for parts in tables.values():
            for run in _split_runs(parts):
                rows += _read_table(run)
    return rows


def _continues(grid: list[GridRow], previous: list[GridRow]) -> bool:
    """행 조항이 없는 표 블록이 앞 표의 이어짐인지(684 동탄: 쪽을 넘긴 모집대상 표).

    머리행이 없고 열 수가 앞 표와 같을 때만 잇는다. 열이 1~2개 적은 이어짐은 514 규칙이 받는다.
    """
    if not grid or any(r.is_head for r in grid):
        return False
    width = max(len(r.cells) for r in grid)
    return width == max((len(r.cells) for r in previous), default=0) or is_narrow_continuation(
        grid, previous
    )


def _split_runs(parts: list[tuple[str, list[GridRow]]]) -> list[list[tuple[str, list[GridRow]]]]:
    """머리행이 있는 블록은 자기 머리글로 읽고, 머리행 없는 뒤 블록만 앞 블록에 붙인다.

    머리행 없는 뒤 블록이 열 1~2개 적으면 왼쪽을 빈 칸으로 채운다.
    """
    runs: list[list[tuple[str, list[GridRow]]]] = []
    for clause_id, grid in parts:
        if runs and not any(r.is_head for r in grid):
            previous = runs[-1][-1][1]
            if is_narrow_continuation(grid, previous):
                pad_narrow_rows(grid, max(len(r.cells) for r in previous))
            runs[-1].append((clause_id, grid))
        else:
            runs.append([(clause_id, grid)])
    return runs


def _read_table(parts: list[tuple[str, list[GridRow]]]) -> list[_Row]:
    grid = parts[0][1]
    labels = [_normalize(label) for label in build_header_labels(grid)]
    type_columns = _find_columns(labels, _TYPE_LABEL)
    area_columns = _find_columns(labels, _AREA_LABEL)
    count_columns = _find_count_columns(labels)
    area_heads = [i for i, label in enumerate(labels) if _AREA_HEAD in label]
    by_sum = len(area_columns) != 1 and bool(area_heads)
    target_columns = _find_columns(labels, _TARGET_LABEL)
    recruit_columns = _find_columns(labels, _RECRUIT_LABEL)
    allocates = len(target_columns) == 1 and bool(recruit_columns)
    if not type_columns or not (len(area_columns) == 1 or count_columns or by_sum or allocates):
        return []
    complex_columns = [i for i, label in enumerate(labels) if "단지명" in label or label == "단지"]
    # 칸 수가 머리글과 달라도 면적 칸보다 왼쪽 칸은 어긋나지 않는다(머리글이 뭉개진 표, 496)
    left_of_area = by_sum and max(type_columns + complex_columns[:1]) < area_heads[0]
    has_head = any(r.is_head for r in grid)
    count_labels = [labels[i] for i in count_columns]
    stated = [m for label in count_labels for m in [_STATED_TOTAL.search(label)] if m]
    stated_total = None
    if len(count_labels) == 1 and stated:
        stated_total = int(stated[0].group(1).replace(",", ""))
    rows: list[_Row] = []
    first_seen = False
    complex_name: str | None = None
    tagged = [(cid, n == 0, row) for n, (cid, part) in enumerate(parts) for row in part]
    for clause_id, is_first, grid_row in tagged:
        if grid_row.is_head:
            continue
        if is_first and not has_head and not first_seen:
            first_seen = True  # 머리행 없는 표의 첫 행은 머리글이다
            continue
        cells = grid_row.cells
        if not is_first and _is_repeated_head(cells, type_columns):
            continue  # 뒤 쪽에 thead 없이 다시 적은 머리행
        aligned = len(cells) == len(labels)
        if not aligned and not left_of_area:
            continue
        house_types = frozenset(
            _normalize(cells[i]) for i in type_columns if i < len(cells) and cells[i]
        )
        if complex_columns and complex_columns[0] < len(cells):
            # 쪽을 넘는 rowspan은 뒤 블록에서 빈 칸이 된다. 앞 행의 단지를 쓴다(684)
            complex_name = _normalize(cells[complex_columns[0]]) or complex_name
        if not house_types:  # 소계 행
            continue
        if by_sum:
            area = _find_area_by_sum(cells)
        else:
            area = _read_area(cells[area_columns[0]]) if len(area_columns) == 1 else None
        rows.append(
            _Row(
                clause_id=clause_id,
                complex_name=complex_name if complex_columns else None,
                house_types=house_types,
                area=area,
                count=_read_count(cells, grid_row.owns, count_columns) if aligned else None,
                aligned=aligned,
                house_type=next(
                    (cells[i].strip() for i in type_columns if i < len(cells) and cells[i].strip()),
                    "",
                ),
                targets=_read_targets(cells, target_columns) if aligned else (),
                recruit=_read_count(cells, grid_row.owns, recruit_columns[:1])
                if aligned and recruit_columns
                else None,
                table_id=parts[0][0],
                count_shared=aligned
                and bool(count_columns)
                and not any(grid_row.owns[i] for i in count_columns),
                waitlist=any(_WAITLIST_LABEL in label for label in count_labels),
                stated_total=stated_total,
            )
        )
    return rows


def _read_targets(cells: list[str], columns: list[int]) -> tuple[str, ...]:
    if len(columns) != 1:
        return ()
    return tuple(t for t in _TARGET_SPLIT.split(cells[columns[0]].strip()) if t)


def _is_repeated_head(cells: list[str], type_columns: list[int]) -> bool:
    return any(i < len(cells) and _TYPE_LABEL.search(_normalize(cells[i])) for i in type_columns)


def _find_columns(labels: list[str], pattern: re.Pattern[str]) -> list[int]:
    return [i for i, label in enumerate(labels) if pattern.search(label)]


def _find_count_columns(labels: list[str]) -> list[int]:
    """계 칸이 있으면 계만 읽는다. 없으면 우선·일반처럼 나뉜 칸을 모두 더한다."""
    totals = _find_columns(labels, _COUNT_TOTAL_LABEL)
    return totals or _find_columns(labels, _COUNT_LABEL)


def _read_area(cell: str) -> float | None:
    if not _AREA_VALUE.fullmatch(cell.strip()):
        return None
    area = float(cell)
    return area if _MIN_AREA <= area <= _MAX_AREA else None


def _find_area_by_sum(cells: list[str]) -> float | None:
    """앞 칸들의 합이 마지막 칸과 같은 연속 숫자 칸을 찾아 첫 칸(주거전용)을 돌려준다."""
    values = [float(c) if _SUM_NUMBER.fullmatch(c.strip()) else None for c in cells]
    for start in range(len(values)):
        for size in _SUM_PARTS:
            run = values[start : start + size]
            if len(run) < size or any(v is None for v in run):
                break
            parts = [v for v in run if v is not None]
            decimals = sum("." in c for c in cells[start : start + size])
            if (
                decimals >= _SUM_MIN_DECIMALS
                and abs(sum(parts[:-1]) - parts[-1]) <= _SUM_TOLERANCE
                and _MIN_AREA <= parts[0] <= _MAX_AREA
                and parts[-1] > parts[0]
            ):
                return parts[0]
    return None


def _read_count(cells: list[str], owns: list[bool], columns: list[int]) -> int | None:
    if not columns:
        return None
    total = 0
    for i in columns:
        cell = cells[i].strip()
        if not owns[i] or cell in _NO_COUNT:
            continue
        if not _COUNT_VALUE.fullmatch(cell):
            return None
        total += int(cell.replace(",", ""))
    return total


def _is_same_complex(row_name: str | None, unit_name: str | None) -> bool:
    if row_name is None or unit_name is None:
        return True
    return row_name in unit_name or unit_name in row_name


def _normalize(text: str) -> str:
    return _SPACE.sub("", text)

"""LH 공고 추출 결과를 LH API 값과 대조한다(786). DB만 읽는다. 크레딧 0.

783이 저장한 LH 상세·공급정보 값(단지·주택형·단지 일정)과 784·799가 저장한 연결
(모집단위 ↔ 단지, 주택형 ↔ 단지)을 공개 차수의 추출 결과와 맞춰 보고, 어긋난 것을 공고별로 낸다.

    # 서버: sudo docker exec oinkoink-ai-worker python -m oinkoink_ai.evaluation.lh_crosscheck
    # 이미지에 아직 없으면 표준 입력으로 넘긴다(python -I - [공고 버전 id …] < lh_crosscheck.py)

매입·전세(`supply_frame`이 단지형이 아님)는 공급 행이 호 단위라 일정만 본다.
"""

from __future__ import annotations

import argparse
import json
import re
import sys
from collections import Counter, defaultdict
from collections.abc import Callable, Iterable, Mapping, Sequence
from dataclasses import asdict, dataclass, field
from datetime import date, datetime
from enum import StrEnum
from typing import Any

from oinkoink_ai.schema.codes import ScheduleEvent
from oinkoink_ai.schema.models import RecruitUnit, RentCondition, ScheduleItem, SupplyAllocation
from oinkoink_ai.store.complex_links import build_house_type_key

# 추출 주택형에 적힌 전용면적(「26.37」, 「074.8500A」). 이만큼까지는 같은 면적으로 본다
_AREA_IN_HOUSE_TYPE = re.compile(r"^0*(\d+\.\d+)")
_AREA_TOLERANCE = 0.01
# API 단지 일정 칸(783 `ComplexSchedule`) → 추출 일정 종류
_SCHEDULE_FIELDS = (
    ("application_start", ScheduleEvent.APPLY),
    ("application_end", ScheduleEvent.APPLY),
    ("document_target_announcement", ScheduleEvent.DOC_TARGET_ANNOUNCE),
    ("winner_announcement", ScheduleEvent.WINNER_ANNOUNCE),
    ("contract_start", ScheduleEvent.CONTRACT),
    ("contract_end", ScheduleEvent.CONTRACT),
)
_UNDECIDED_YEAR = "9999"  # LH가 미정 날짜에 쓰는 값(9999-12-31)
_SALE_CONVERSION = "060"  # 분양전환. 공급정보에 보증금·월임대료가 숫자로 온다


class MismatchKind(StrEnum):
    COMPLEX_COUNT = "COMPLEX_COUNT"  # 단지 수 ↔ 단지형 모집단위 수
    UNIT_UNLINKED = "UNIT_UNLINKED"  # 배정이 있는데 단지에 안 이어진 모집단위
    COMPLEX_UNLINKED = "COMPLEX_UNLINKED"  # 어느 모집단위도 가리키지 않는 단지
    NO_ALLOCATION = "NO_ALLOCATION"  # API 주택형은 있는데 배정이 하나도 없다
    HOUSE_TYPE_MISSING = "HOUSE_TYPE_MISSING"  # API 주택형에 이어진 배정이 없다
    HOUSE_TYPE_EXTRA = "HOUSE_TYPE_EXTRA"  # 배정 주택형이 API 주택형에 안 이어졌다
    AREA = "AREA"  # 주택형에 적힌 전용면적이 API와 다르다
    SUPPLY_COUNT = "SUPPLY_COUNT"  # API 공급 세대(NOW_HSH_CNT) ↔ 배정 호수
    SCHEDULE = "SCHEDULE"  # 같은 종류의 추출 일정은 있는데 API 날짜가 없다
    SCHEDULE_ABSENT = "SCHEDULE_ABSENT"  # API 일정 종류가 추출에 아예 없다
    RENT_060 = "RENT_060"  # 060 보증금·월임대료가 이어진 임대조건에 없다


@dataclass(frozen=True)
class ApiHouseType:
    """단지의 API 주택형 한 줄(`notice_complex_house_type`)."""

    house_type: str
    key: str | None
    exclusive_area: float | None = None
    supply_count: int | None = None  # NOW_HSH_CNT
    deposit: int | None = None
    monthly_rent: int | None = None


@dataclass(frozen=True)
class ApiComplex:
    """API 단지 하나와 그 주택형·일정."""

    complex_id: int
    name: str
    house_types: Sequence[ApiHouseType] = ()
    schedules: Sequence[Mapping[str, Any]] = ()  # `notice_complex.schedule_json` 행


@dataclass(frozen=True)
class HouseTypeLink:
    """주택형 연결 한 줄(`house_type_complex_link`). id는 추출 결과의 id다."""

    row_id: str  # supply_allocation_id 또는 rent_condition_id
    complex_id: int
    key: str


@dataclass
class LhNotice:
    """대조 재료. 추출 행은 공개 차수, 연결 행은 그 차수에 걸린 것이다."""

    notice_version_id: str
    title: str
    by_complex: bool  # 단지형(주택형·공급 세대를 본다). 매입·전세는 False
    compare_rent: bool  # 060
    units: Sequence[RecruitUnit]
    allocations: Sequence[SupplyAllocation]
    rents: Sequence[RentCondition]
    schedules: Sequence[ScheduleItem]
    complexes: Sequence[ApiComplex]
    unit_links: Mapping[str, Sequence[int]] = field(default_factory=dict)  # 모집단위 → 단지 id
    allocation_links: Sequence[HouseTypeLink] = ()
    rent_links: Sequence[HouseTypeLink] = ()


@dataclass(frozen=True)
class Mismatch:
    kind: MismatchKind
    complex_name: str | None
    detail: str


def list_lh_mismatches(notice: LhNotice) -> list[Mismatch]:
    """한 공고의 어긋남. 맞으면 빈 목록이다."""
    found: list[Mismatch] = []
    if notice.by_complex:
        found += _list_complex_mismatches(notice)
        has_house_types = any(c.house_types for c in notice.complexes)
        if has_house_types and not notice.allocations:
            found.append(Mismatch(MismatchKind.NO_ALLOCATION, None, "배정 0줄"))
        for complex_ in notice.complexes:
            if complex_.house_types and notice.allocations:
                found += _list_house_type_mismatches(notice, complex_)
            if notice.compare_rent:
                found += _list_rent_mismatches(notice, complex_)
    found += _list_schedule_mismatches(notice)
    return found


def _list_complex_mismatches(notice: LhNotice) -> list[Mismatch]:
    found = []
    complex_units = [u for u in notice.units if u.unit_kind == "COMPLEX"]
    if len(complex_units) != len(notice.complexes):
        found.append(
            Mismatch(
                MismatchKind.COMPLEX_COUNT,
                None,
                f"API 단지 {len(notice.complexes)} ↔ 단지형 모집단위 {len(complex_units)}",
            )
        )
    allocated = {a.recruit_unit_id for a in notice.allocations}
    for unit in notice.units:
        if unit.recruit_unit_id in allocated and not notice.unit_links.get(unit.recruit_unit_id):
            found.append(Mismatch(MismatchKind.UNIT_UNLINKED, None, unit.name))
    linked = {cid for cids in notice.unit_links.values() for cid in cids}
    for complex_ in notice.complexes:
        if complex_.complex_id not in linked:
            found.append(Mismatch(MismatchKind.COMPLEX_UNLINKED, complex_.name, complex_.name))
    return found


def _list_house_type_mismatches(notice: LhNotice, complex_: ApiComplex) -> list[Mismatch]:
    found = []
    name = complex_.name
    by_id = {a.supply_allocation_id: a for a in notice.allocations}
    links = [link for link in notice.allocation_links if link.complex_id == complex_.complex_id]
    linked_ids = {link.row_id for link in notice.allocation_links}
    # 여러 주택형을 한 줄에 쓴 배정(「26A/26B」)은 키가 「26A,26B」로 이어진다
    linked_keys = {piece for link in links for piece in link.key.split(",")}

    missing = {
        house.house_type
        for house in complex_.house_types
        if house.supply_count != 0 and (house.key is None or house.key not in linked_keys)
    }
    found += [Mismatch(MismatchKind.HOUSE_TYPE_MISSING, name, text) for text in sorted(missing)]

    units = {uid for uid, cids in notice.unit_links.items() if complex_.complex_id in cids}
    extra = sorted(
        {
            a.house_type
            for a in notice.allocations
            if a.recruit_unit_id in units and a.supply_allocation_id not in linked_ids
        }
    )
    found += [Mismatch(MismatchKind.HOUSE_TYPE_EXTRA, name, text) for text in extra]

    areas: dict[str, set[float]] = defaultdict(set)
    for house in complex_.house_types:
        if house.key is not None and house.exclusive_area is not None:
            areas[house.key].add(house.exclusive_area)
    checked: set[str] = set()
    for link in links:
        allocation = by_id.get(link.row_id)
        if allocation is None or allocation.house_type in checked:
            continue
        checked.add(allocation.house_type)
        area = _find_area(allocation.house_type)
        api_areas = {a for piece in link.key.split(",") for a in areas.get(piece, ())}
        if area is None or not api_areas:
            continue
        if all(abs(area - a) > _AREA_TOLERANCE for a in api_areas):
            listed = "·".join(f"{a:g}" for a in sorted(api_areas))
            found.append(
                Mismatch(MismatchKind.AREA, name, f"{allocation.house_type} ↔ API {listed}㎡")
            )

    # 공급 세대는 이어진 키(여러 조각이면 조각 합) 단위로 센다. API는 신청 계층별 줄이라 더한다.
    # NOW_HSH_CNT는 공고마다 당첨자+예비자 합(울산다운2 16형 122+100=222)이거나, 예비입주자 모집이면
    # 예비자 수(광주쌍촌 190)다. 당첨자·예비자·합 중 하나와 같으면 맞음으로 본다
    for key in sorted({link.key for link in links}):
        pieces = key.split(",")
        counts = [h.supply_count for h in complex_.house_types if h.key in pieces]
        if not counts or all(c is None for c in counts):
            continue
        api_count = sum(c for c in counts if c is not None)
        allocations = [by_id[x.row_id] for x in links if x.key == key and x.row_id in by_id]
        units = _count_recruited(allocations, lambda a: a.units)
        waitlist = _count_recruited(allocations, lambda a: a.waitlist_units or 0)
        if api_count not in (units, waitlist, units + waitlist):
            extracted = f"{units}+예비 {waitlist}" if waitlist else str(units)
            detail = f"{key}: API {api_count} ↔ 배정 {extracted}"
            if len(allocations) > 1 and (
                all(a.units == api_count for a in allocations)
                or all(a.waitlist_units == api_count for a in allocations)
            ):
                detail += " (같은 호수가 신청 유형마다 묶음 없이 반복)"
            found.append(Mismatch(MismatchKind.SUPPLY_COUNT, name, detail))
    return found


def _list_rent_mismatches(notice: LhNotice, complex_: ApiComplex) -> list[Mismatch]:
    found = []
    by_id = {r.rent_condition_id: r for r in notice.rents}
    for house in complex_.house_types:
        if house.deposit is None and house.monthly_rent is None:
            continue
        rows = [
            by_id[link.row_id]
            for link in notice.rent_links
            if link.complex_id == complex_.complex_id
            and house.key in link.key.split(",")
            and link.row_id in by_id
        ]
        if any(r.deposit == house.deposit and r.monthly_rent == house.monthly_rent for r in rows):
            continue
        extracted = ", ".join(sorted({f"{r.deposit}/{r.monthly_rent}" for r in rows})) or "없음"
        found.append(
            Mismatch(
                MismatchKind.RENT_060,
                complex_.name,
                f"{house.house_type}: API {house.deposit}/{house.monthly_rent} ↔ 추출 {extracted}",
            )
        )
    return found


def _list_schedule_mismatches(notice: LhNotice) -> list[Mismatch]:
    extracted: dict[str, set[str]] = defaultdict(set)
    for item in notice.schedules:
        for value in (item.starts_at, item.ends_at):
            if value is not None:
                extracted[item.event].add(_format_date(value))
    # (칸, 날짜) → 그 일정을 가진 단지 이름. 단지마다 같은 공고 전체 일정은 한 번만 낸다
    missing: dict[tuple[str, str], list[str]] = defaultdict(list)
    for complex_ in notice.complexes:
        for row in complex_.schedules:
            for column, event in _SCHEDULE_FIELDS:
                day = row.get(column)
                if day and not day.startswith(_UNDECIDED_YEAR) and day not in extracted[event]:
                    missing[(column, day)].append(complex_.name)
    found = []
    events = dict(_SCHEDULE_FIELDS)
    for (column, day), names in missing.items():
        complex_name = None if len(names) == len(notice.complexes) else ", ".join(names)
        if extracted[events[column]]:
            kind = MismatchKind.SCHEDULE
            detail = f"{column} {day} ↔ 추출 {', '.join(sorted(extracted[events[column]]))}"
        else:
            kind, detail = MismatchKind.SCHEDULE_ABSENT, f"{column} {day}"
        found.append(Mismatch(kind, complex_name, detail))
    return found


def _find_area(house_type: str) -> float | None:
    match = _AREA_IN_HOUSE_TYPE.match(house_type.strip())
    return float(match.group(1)) if match else None


def _format_date(value: date | datetime) -> str:
    return (value.date() if isinstance(value, datetime) else value).isoformat()


def _count_recruited(
    allocations: Iterable[SupplyAllocation], read: Callable[[SupplyAllocation], int]
) -> int:
    """배정 호수(`read`로 고른 칸). 같은 묶음(`allocation_group_id`)은 한 번만 센다(BE A11·A15)."""
    total = 0
    grouped: dict[str, int] = {}
    for a in {a.supply_allocation_id: a for a in allocations}.values():
        if a.allocation_group_id:
            grouped[a.allocation_group_id] = max(grouped.get(a.allocation_group_id, 0), read(a))
        else:
            total += read(a)
    return total + sum(grouped.values())


@dataclass
class CrosscheckReport:
    notices: list[dict[str, Any]]
    # 유형 → {"notices": 공고 수, "rows": 어긋남 수}
    summary: dict[str, dict[str, int]]
    checked: int
    by_complex: int


def build_report(notices: Sequence[LhNotice]) -> CrosscheckReport:
    rows: list[dict[str, Any]] = []
    notice_counts: Counter[str] = Counter()
    row_counts: Counter[str] = Counter()
    for notice in notices:
        found = list_lh_mismatches(notice)
        for kind in {m.kind for m in found}:
            notice_counts[kind] += 1
        row_counts.update(m.kind for m in found)
        rows.append(
            {
                "notice_version_id": notice.notice_version_id,
                "title": notice.title,
                "by_complex": notice.by_complex,
                "mismatches": [{**asdict(m), "kind": str(m.kind)} for m in found],
            }
        )
    summary = {
        str(kind): {"notices": notice_counts[kind], "rows": row_counts[kind]}
        for kind in MismatchKind
    }
    return CrosscheckReport(
        notices=rows,
        summary=summary,
        checked=len(notices),
        by_complex=sum(1 for n in notices if n.by_complex),
    )


def list_lh_notices(conn: Any, notice_version_ids: Sequence[str] = ()) -> list[LhNotice]:
    """공개 차수가 있는 LH 공고의 현재 버전을 대조 재료로 읽는다."""
    from oinkoink_ai.store.notice_store import get_extraction_result

    with conn.cursor() as cur:
        cur.execute(_TARGETS)
        heads = [
            h for h in cur.fetchall() if not notice_version_ids or h["vid"] in notice_version_ids
        ]
        notices = []
        for head in heads:
            result = get_extraction_result(
                conn, head["vid"], head["rule_revision"], with_sources=False
            )
            key = (head["notice_version_id"], head["rule_revision"])
            notices.append(
                LhNotice(
                    notice_version_id=head["vid"],
                    title=head["title"],
                    by_complex=head["supply_frame"] == "COMPLEX",
                    compare_rent=_find_supply_code(head["detail"]) == _SALE_CONVERSION,
                    units=result.recruit_unit,
                    allocations=result.supply_allocation,
                    rents=result.rent_condition,
                    schedules=result.schedule_item,
                    complexes=_list_complexes(cur, head["notice_version_id"]),
                    unit_links=_list_unit_links(cur, key),
                    allocation_links=_list_links(cur, key, _ALLOCATION_LINKS),
                    rent_links=_list_links(cur, key, _RENT_LINKS),
                )
            )
    return notices


def main(argv: list[str] | None = None) -> int:
    from oinkoink_ai.core.config import get_settings
    from oinkoink_ai.store.db import open_connection

    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("notice_version_ids", nargs="*", help="이 공고 버전만(예: NV-LH-…-1)")
    args = parser.parse_args(argv)
    with open_connection(get_settings()) as conn:
        conn.read_only = True
        notices = list_lh_notices(conn, args.notice_version_ids)
    report = build_report(notices)
    sys.stdout.write(json.dumps(asdict(report), ensure_ascii=False, indent=2) + "\n")
    return 0


# 공개 차수가 있고 숨기지 않은 LH 공고의 현재 버전
_TARGETS = """
    select v.notice_version_id, v.source_notice_version_id as vid, v.rule_revision, n.title,
           stm.supply_frame, s.response_json as detail
    from housing.notice n
    join housing.notice_version v on v.notice_version_id = n.current_notice_version_id
    left join housing.supply_type_mapping stm
      on stm.supply_type_mapping_id = n.supply_type_mapping_id
    left join housing.notice_source_response s
      on s.notice_version_id = v.notice_version_id and s.source_kind = 'LH_DETAIL'
    where n.agency = 'LH' and n.hidden_at is null and v.rule_revision is not null
      and v.source_notice_version_id like 'NV-LH-%%'
    order by v.source_notice_version_id"""

# 다시 받을 때 남은 옛 주택형 행은 뺀다(784 `_list_supply_house_types`와 같은 기준)
_HOUSE_TYPES = """
    select t.notice_complex_id, t.house_type, t.house_type_key, t.exclusive_area,
           t.supply_household_count, t.deposit_amount, t.monthly_rent
    from housing.notice_complex_house_type t
    join housing.notice_complex c on c.notice_complex_id = t.notice_complex_id
    join (select notice_complex_id, max(collected_at) as latest
          from housing.notice_complex_house_type group by notice_complex_id) m
      on m.notice_complex_id = t.notice_complex_id
    where c.notice_version_id = %s and t.collected_at >= m.latest - interval '10 minutes'
    order by t.notice_complex_id, t.row_order"""

_ALLOCATION_LINKS = """
    select a.source_supply_allocation_id as row_id, l.notice_complex_id, l.house_type_key
    from housing.house_type_complex_link l
    join housing.supply_allocation a on a.supply_allocation_id = l.supply_allocation_id
    where a.notice_version_id = %s and a.rule_revision = %s"""

_RENT_LINKS = """
    select r.source_rent_condition_id as row_id, l.notice_complex_id, l.house_type_key
    from housing.house_type_complex_link l
    join housing.rental_terms r on r.rent_condition_id = l.rent_condition_id
    where r.notice_version_id = %s and r.rule_revision = %s"""


def _list_complexes(cur: Any, notice_version_id: int) -> list[ApiComplex]:
    cur.execute(_HOUSE_TYPES, (notice_version_id,))
    houses: dict[int, list[ApiHouseType]] = defaultdict(list)
    for row in cur.fetchall():
        houses[row["notice_complex_id"]].append(
            ApiHouseType(
                house_type=row["house_type"],
                key=build_house_type_key(row["house_type"]) or row["house_type_key"],
                exclusive_area=_to_float(row["exclusive_area"]),
                supply_count=row["supply_household_count"],
                deposit=row["deposit_amount"],
                monthly_rent=row["monthly_rent"],
            )
        )
    cur.execute(
        "select notice_complex_id, name, schedule_json from housing.notice_complex"
        " where notice_version_id = %s order by complex_order",
        (notice_version_id,),
    )
    return [
        ApiComplex(
            complex_id=row["notice_complex_id"],
            name=row["name"],
            house_types=houses.get(row["notice_complex_id"], []),
            schedules=row["schedule_json"] or [],
        )
        for row in cur.fetchall()
    ]


def _list_unit_links(cur: Any, key: tuple[int, int]) -> dict[str, list[int]]:
    cur.execute(
        """select u.source_recruit_unit_id as unit_id, l.notice_complex_id
           from housing.recruitment_unit_complex_link l
           join housing.recruitment_unit u on u.recruit_unit_id = l.recruit_unit_id
           where u.notice_version_id = %s and u.rule_revision = %s""",
        key,
    )
    links: dict[str, list[int]] = defaultdict(list)
    for row in cur.fetchall():
        links[row["unit_id"]].append(row["notice_complex_id"])
    return dict(links)


def _list_links(cur: Any, key: tuple[int, int], query: str) -> list[HouseTypeLink]:
    cur.execute(query, key)
    return [
        HouseTypeLink(row["row_id"], row["notice_complex_id"], row["house_type_key"])
        for row in cur.fetchall()
    ]


def _find_supply_code(detail: Any) -> str | None:
    """상세 응답의 `dsSch` 공급 유형 코드(`SPL_INF_TP_CD`, 060·063 등)."""
    blocks = detail if isinstance(detail, list) else [detail or {}]
    for block in blocks:
        rows = block.get("dsSch") if isinstance(block, dict) else None
        if rows:
            return rows[0].get("SPL_INF_TP_CD")
    return None


def _to_float(value: Any) -> float | None:
    return float(value) if value is not None else None


if __name__ == "__main__":
    raise SystemExit(main())

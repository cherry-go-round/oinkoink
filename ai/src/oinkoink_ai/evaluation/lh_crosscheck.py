"""LH 공고 추출 결과를 LH API 값과 대조한다(786). DB만 읽는다. 크레딧 0.

783이 저장한 LH 상세·공급정보 값(단지·주택형·단지 일정)을 추출 결과와 맞춰 보고, 어긋난 것을
공고별로 낸다. 모집단위 ↔ 단지, 주택형 ↔ 단지 연결은 784 맞추기 규칙으로 그 자리에서 잇는다
(-817, 차수 0에는 저장된 연결이 없다). `--revision first`면 차수 0, 기본은 공개 차수다.
비교 단위마다 본 수와 어긋난 수로 일치율을 낸다.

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
from zoneinfo import ZoneInfo

from oinkoink_ai.schema.codes import ScheduleEvent
from oinkoink_ai.schema.models import RecruitUnit, RentCondition, ScheduleItem, SupplyAllocation
from oinkoink_ai.store.complex_links import (
    HouseTypeRow,
    SupplyHouseType,
    UnitRow,
    build_house_type_key,
    match_house_type_rows,
    match_unit_complexes,
)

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
_SALE_CONVERSION = "060"
_KST = ZoneInfo("Asia/Seoul")  # 분양전환. 공급정보에 보증금·월임대료가 숫자로 온다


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
    first_extracted_on: date | None = None  # 차수 0을 만든 날(KST)


@dataclass(frozen=True)
class Mismatch:
    kind: MismatchKind
    complex_name: str | None
    detail: str


@dataclass
class LhCheck:
    """한 공고의 대조 결과. `checks`는 비교 단위(`CHECK_OF` 값)별 본 수(-817 일치율 분모)."""

    mismatches: list[Mismatch] = field(default_factory=list)
    checks: Counter[str] = field(default_factory=Counter)


# 어긋남 유형 → 비교 단위. 일치율 = 1 - 그 단위의 어긋남 수 / 본 수
CHECK_OF = {
    MismatchKind.COMPLEX_COUNT: "complex_count",
    MismatchKind.UNIT_UNLINKED: "unit_link",
    MismatchKind.COMPLEX_UNLINKED: "complex_link",
    MismatchKind.NO_ALLOCATION: "allocation",
    MismatchKind.HOUSE_TYPE_MISSING: "house_type_missing",
    MismatchKind.HOUSE_TYPE_EXTRA: "house_type_extra",
    MismatchKind.AREA: "area",
    MismatchKind.SUPPLY_COUNT: "supply_count",
    MismatchKind.SCHEDULE: "schedule",
    MismatchKind.SCHEDULE_ABSENT: "schedule",
    MismatchKind.RENT_060: "rent_060",
}


def list_lh_mismatches(notice: LhNotice) -> list[Mismatch]:
    """한 공고의 어긋남. 맞으면 빈 목록이다."""
    return build_lh_check(notice).mismatches


def build_lh_check(notice: LhNotice) -> LhCheck:
    """한 공고의 어긋남과 비교 단위별 본 수."""
    check = LhCheck()
    if notice.by_complex:
        check.mismatches += _list_complex_mismatches(notice, check.checks)
        has_house_types = any(c.house_types for c in notice.complexes)
        if has_house_types:
            check.checks["allocation"] += 1
            if not notice.allocations:
                check.mismatches.append(Mismatch(MismatchKind.NO_ALLOCATION, None, "배정 0줄"))
        for complex_ in notice.complexes:
            if complex_.house_types and notice.allocations:
                check.mismatches += _list_house_type_mismatches(notice, complex_, check.checks)
            if notice.compare_rent:
                check.mismatches += _list_rent_mismatches(notice, complex_, check.checks)
    check.mismatches += _list_schedule_mismatches(notice, check.checks)
    return check


def _list_complex_mismatches(notice: LhNotice, checks: Counter[str]) -> list[Mismatch]:
    found = []
    complex_units = [u for u in notice.units if u.unit_kind == "COMPLEX"]
    checks["complex_count"] += 1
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
        if unit.recruit_unit_id not in allocated:
            continue
        checks["unit_link"] += 1
        if not notice.unit_links.get(unit.recruit_unit_id):
            found.append(Mismatch(MismatchKind.UNIT_UNLINKED, None, unit.name))
    linked = {cid for cids in notice.unit_links.values() for cid in cids}
    checks["complex_link"] += len(notice.complexes)
    for complex_ in notice.complexes:
        if complex_.complex_id not in linked:
            found.append(Mismatch(MismatchKind.COMPLEX_UNLINKED, complex_.name, complex_.name))
    return found


def _list_house_type_mismatches(
    notice: LhNotice, complex_: ApiComplex, checks: Counter[str]
) -> list[Mismatch]:
    found = []
    name = complex_.name
    by_id = {a.supply_allocation_id: a for a in notice.allocations}
    links = [link for link in notice.allocation_links if link.complex_id == complex_.complex_id]
    linked_ids = {link.row_id for link in notice.allocation_links}
    # 여러 주택형을 한 줄에 쓴 배정(「26A/26B」)은 키가 「26A,26B」로 이어진다
    linked_keys = {piece for link in links for piece in link.key.split(",")}

    supplied = {house for house in complex_.house_types if house.supply_count != 0}
    checks["house_type_missing"] += len({house.house_type for house in supplied})
    missing = {
        house.house_type for house in supplied if house.key is None or house.key not in linked_keys
    }
    found += [Mismatch(MismatchKind.HOUSE_TYPE_MISSING, name, text) for text in sorted(missing)]

    units = {uid for uid, cids in notice.unit_links.items() if complex_.complex_id in cids}
    unit_allocations = [a for a in notice.allocations if a.recruit_unit_id in units]
    checks["house_type_extra"] += len({a.house_type for a in unit_allocations})
    extra = sorted(
        {a.house_type for a in unit_allocations if a.supply_allocation_id not in linked_ids}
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
        checks["area"] += 1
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
        checks["supply_count"] += 1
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


def _list_rent_mismatches(
    notice: LhNotice, complex_: ApiComplex, checks: Counter[str]
) -> list[Mismatch]:
    found = []
    by_id = {r.rent_condition_id: r for r in notice.rents}
    for house in complex_.house_types:
        if house.deposit is None and house.monthly_rent is None:
            continue
        checks["rent_060"] += 1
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


def _list_schedule_mismatches(notice: LhNotice, checks: Counter[str]) -> list[Mismatch]:
    extracted: dict[str, set[str]] = defaultdict(set)
    for item in notice.schedules:
        for value in (item.starts_at, item.ends_at):
            if value is not None:
                extracted[item.event].add(_format_date(value))
    # (칸, 날짜) → 그 일정을 가진 단지 이름. 단지마다 같은 공고 전체 일정은 한 번만 낸다
    missing: dict[tuple[str, str], list[str]] = defaultdict(list)
    seen: set[tuple[str, str]] = set()
    for complex_ in notice.complexes:
        for row in complex_.schedules:
            for column, event in _SCHEDULE_FIELDS:
                day = row.get(column)
                if not day or day.startswith(_UNDECIDED_YEAR):
                    continue
                seen.add((column, day))
                if day not in extracted[event]:
                    missing[(column, day)].append(complex_.name)
    checks["schedule"] += len(seen)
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


class Revision(StrEnum):
    """대조할 차수(-817). 첫 자동 추출(차수 0)이거나 지금 공개한 차수다."""

    FIRST = "first"
    CURRENT = "current"


@dataclass
class CrosscheckReport:
    revision: str
    notices: list[dict[str, Any]]
    # 유형 → {"notices": 공고 수, "rows": 어긋남 수}
    summary: dict[str, dict[str, int]]
    # 묶음(all·recent) → 비교 단위 → {"checked", "mismatched", "match_rate"}
    rates: dict[str, dict[str, dict[str, Any]]]
    checked: int
    by_complex: int
    recent: int  # 차수 0을 `recent_since` 이후에 만든 공고 수
    failures: list[str] = field(default_factory=list)  # 추출 결과를 읽지 못한 공고 버전


def build_report(
    notices: Sequence[LhNotice],
    *,
    revision: Revision = Revision.CURRENT,
    recent_since: date | None = None,
    failures: Sequence[str] = (),
) -> CrosscheckReport:
    rows: list[dict[str, Any]] = []
    notice_counts: Counter[str] = Counter()
    row_counts: Counter[str] = Counter()
    checks: dict[str, Counter[str]] = {"all": Counter(), "recent": Counter()}
    misses: dict[str, Counter[str]] = {"all": Counter(), "recent": Counter()}
    recent = 0
    for notice in notices:
        check = build_lh_check(notice)
        found = check.mismatches
        is_recent = _is_recent(notice, recent_since)
        recent += is_recent
        for group in ("all", "recent") if is_recent else ("all",):
            checks[group].update(check.checks)
            misses[group].update(CHECK_OF[m.kind] for m in found)
        for kind in {m.kind for m in found}:
            notice_counts[kind] += 1
        row_counts.update(m.kind for m in found)
        rows.append(
            {
                "notice_version_id": notice.notice_version_id,
                "title": notice.title,
                "by_complex": notice.by_complex,
                "recent": is_recent,
                "mismatches": [{**asdict(m), "kind": str(m.kind)} for m in found],
            }
        )
    summary = {
        str(kind): {"notices": notice_counts[kind], "rows": row_counts[kind]}
        for kind in MismatchKind
    }
    return CrosscheckReport(
        revision=str(revision),
        notices=rows,
        summary=summary,
        rates={group: _build_rates(checks[group], misses[group]) for group in checks},
        checked=len(notices),
        by_complex=sum(1 for n in notices if n.by_complex),
        recent=recent,
        failures=list(failures),
    )


def _build_rates(checks: Counter[str], misses: Counter[str]) -> dict[str, dict[str, Any]]:
    rates = {}
    for name in sorted(set(CHECK_OF.values())):
        checked, mismatched = checks[name], misses[name]
        rate = round(1 - mismatched / checked, 4) if checked else None
        rates[name] = {"checked": checked, "mismatched": mismatched, "match_rate": rate}
    return rates


def _is_recent(notice: LhNotice, since: date | None) -> bool:
    return (
        since is not None
        and notice.first_extracted_on is not None
        and (notice.first_extracted_on >= since)
    )


def build_links(
    units: Sequence[RecruitUnit],
    allocations: Sequence[SupplyAllocation],
    rents: Sequence[RentCondition],
    complexes: Sequence[ApiComplex],
) -> tuple[dict[str, list[int]], list[HouseTypeLink], list[HouseTypeLink]]:
    """784 맞추기 규칙으로 모집단위·배정·임대조건을 API 단지에 잇는다(-817, 저장된 연결 없이).

    차수 0에는 저장된 연결이 없어, 두 차수 모두 같은 규칙으로 그 자리에서 잇는다.
    """
    unit_rows = [UnitRow(u.recruit_unit_id, u.name, u.unit_kind) for u in units]
    names = [c.name for c in complexes]
    unit_complex: dict[object, object] = {}
    for unit_id, index, _ in match_unit_complexes(unit_rows, names):
        if index is not None:
            unit_complex[unit_id] = complexes[index].complex_id
    supply = {
        c.complex_id: [
            SupplyHouseType(h.house_type, h.exclusive_area, h.key) for h in c.house_types
        ]
        for c in complexes
    }
    rows = [
        HouseTypeRow("ALLOCATION", a.supply_allocation_id, a.recruit_unit_id, a.house_type)
        for a in allocations
    ] + [
        HouseTypeRow("RENT", r.rent_condition_id, r.recruit_unit_id, r.house_type)
        for r in rents
        if r.house_type
    ]
    complex_ids = [c.complex_id for c in complexes]
    allocation_links: list[HouseTypeLink] = []
    rent_links: list[HouseTypeLink] = []
    for row, matches in match_house_type_rows(rows, complex_ids, supply, unit_complex):
        target = allocation_links if row.kind == "ALLOCATION" else rent_links
        for complex_id, keys, _ in matches:
            target.append(HouseTypeLink(str(row.row_id), int(str(complex_id)), ",".join(keys)))
    unit_links = {str(uid): [int(str(cid))] for uid, cid in unit_complex.items()}
    return unit_links, allocation_links, rent_links


def list_lh_notices(
    conn: Any,
    notice_version_ids: Sequence[str] = (),
    *,
    revision: Revision = Revision.CURRENT,
    failures: list[str] | None = None,
) -> list[LhNotice]:
    """공개 차수가 있는 LH 공고의 현재 버전을 대조 재료로 읽는다.

    `revision`이 FIRST면 차수 0을 읽는다. 읽지 못한 공고 버전(차수 0이 지금 스키마에 안 맞는 등)은
    `failures`에 넣고 건너뛴다.
    """
    from oinkoink_ai.store.notice_store import get_extraction_result

    with conn.cursor() as cur:
        cur.execute(_TARGETS)
        heads = [
            h for h in cur.fetchall() if not notice_version_ids or h["vid"] in notice_version_ids
        ]
        notices = []
        for head in heads:
            rule_revision = 0 if revision == Revision.FIRST else head["rule_revision"]
            try:
                result = get_extraction_result(conn, head["vid"], rule_revision, with_sources=False)
            except Exception as error:  # 공고 하나를 못 읽어도 나머지는 잰다
                if failures is not None:
                    failures.append(f"{head['vid']}#{rule_revision}: {type(error).__name__}")
                continue
            complexes = _list_complexes(cur, head["notice_version_id"])
            unit_links, allocation_links, rent_links = build_links(
                result.recruit_unit, result.supply_allocation, result.rent_condition, complexes
            )
            first = head["first_extracted_at"]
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
                    complexes=complexes,
                    unit_links=unit_links,
                    allocation_links=allocation_links,
                    rent_links=rent_links,
                    first_extracted_on=first.astimezone(_KST).date() if first else None,
                )
            )
    return notices


def main(argv: list[str] | None = None) -> int:
    from oinkoink_ai.core.config import get_settings
    from oinkoink_ai.store.db import open_connection

    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("notice_version_ids", nargs="*", help="이 공고 버전만(예: NV-LH-…-1)")
    parser.add_argument("--revision", choices=[r.value for r in Revision], default="current")
    parser.add_argument(
        "--recent-since",
        type=date.fromisoformat,
        help="차수 0을 이 날 이후에 만든 공고를 따로 뗀다",
    )
    args = parser.parse_args(argv)
    revision = Revision(args.revision)
    failures: list[str] = []
    with open_connection(get_settings()) as conn:
        conn.read_only = True
        notices = list_lh_notices(
            conn, args.notice_version_ids, revision=revision, failures=failures
        )
    report = build_report(
        notices, revision=revision, recent_since=args.recent_since, failures=failures
    )
    sys.stdout.write(json.dumps(asdict(report), ensure_ascii=False, indent=2) + "\n")
    return 0


# 공개 차수가 있고 숨기지 않은 LH 공고의 현재 버전
_TARGETS = """
    select v.notice_version_id, v.source_notice_version_id as vid, v.rule_revision, n.title,
           stm.supply_frame, s.response_json as detail,
           (select r.extracted_at from housing.notice_revision r
            where r.notice_version_id = v.notice_version_id and r.rule_revision = 0)
             as first_extracted_at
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

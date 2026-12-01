"""공고 단위 마무리(P6b)의 데이터 객체 부분(230). LLM을 다시 부르지 않는다.

입력은 데이터 묶음 추출 결과(모집단위·공급 배정·임대조건·일정)와 조건 묶음이 낸 선정방식이다.
- 모집단위: 묶음끼리 같은 natural_key(이름|시·군·구)를 하나로 합치고 근거를 합친다. 띄어쓰기와 끝
  주택형 목록 괄호만 다른 이름도 같은 단위다(863 「통영 안정」·「장수북동 (36,46,51)」). 이름에 든
  도로명 주소가 같은 단위도 합친다(596, 위치 칸이 더 찬 쪽을 남긴다).
  모집 구분은 P2c의 "전체"다. 하나도 못 뽑았으면 P2c의 "전체" 모집단위를 그대로 쓴다.
- 경로: 표기를 P2c 경로로 맞춘다(`notice_finish.match_track`).
  - 공급 배정은 경로가 필수다. 공통 표기면 경로마다 한 행씩 두고 같은 `allocation_group_id`로
    묶는다(3.2 P33). 못 맞추면 버린다.
  - 임대조건·일정은 못 맞추면 경로 없이(공고 공통) 둔다.
- natural_key: 맞춘 모집단위·경로 키로 다시 만든다. 같은 키의 같은 내용은 합치고(근거 합침), 내용이
  다르면 뒤의 것에 내용 해시를 붙인다(⑤와 같은 방식).
- ④ 선정방식: 경로마다 1행. 공통 표기는 모든 경로에 준다. 같은 경로의 것은 단계를 원문 순서대로
  합치고, 칸 값은 먼저 낸 것을 쓴다. 값이 다르면 처리 기록에 충돌로 남긴다.
  우선공급 경로의 전환 원문은 같은 공급대상의 일반공급 경로 id로 잇는다(304).
모든 판단은 `marks`에 남아 처리 기록(report.json)에 들어간다.
"""

from __future__ import annotations

import hashlib
import json
import re
from collections import Counter
from collections.abc import Sequence
from dataclasses import dataclass, field
from datetime import date, datetime
from typing import Any

from pydantic import BaseModel

from oinkoink_ai.extract.convert_data import WHOLE_HOUSE_TYPE
from oinkoink_ai.extract.notice_prep import NoticePrep
from oinkoink_ai.extract.rules import DataExtraction
from oinkoink_ai.schema.codes import ScheduleEvent, SupplyClass, ValueStatus
from oinkoink_ai.schema.models import (
    ApplyTrack,
    ConversionRule,
    DocRequirement,
    DuplicateRestriction,
    NoticeAction,
    RecruitUnit,
    RentCondition,
    ScheduleItem,
    SelectionMethod,
    SupplyAllocation,
)
from oinkoink_ai.validate.checks import sum_allocation_units
from oinkoink_ai.validate.notice_finish import COMMON, match_track
from oinkoink_ai.validate.track_conditions import find_same_group_general_track

_ROW_ID = re.compile(r"-r\d+$")
_SCHEDULE_ID = re.compile(r"^SI-[0-9A-Za-z]+-(.+)-\d+$")
_CROWDED_SCHEDULES = 3  # 한 조항을 이만큼의 일정이 근거로 쓰면 가로 일정표로 본다
# 신청 일정으로 볼 OTHER 이름(812 익산 「동호지정 신청일」). 「신청서류 준비」는 맞지 않는다
_APPLY_LIKE_LABEL = re.compile(r"신청\s*(?:일|기간|일시)?\s*$")
_BUNDLE_ID_NAME = re.compile(r"B\d+(?:-\d+)?")  # LLM이 묶음 id를 이름으로 낸 모집단위(793 "B24-2")
# 모집단위 이름 속 도로명 주소(596): 「인수봉로 72길 15-18」, 「서하로194번길 6」, 「경인로 70」
_ROAD_ADDRESS = re.compile(r"[가-힣0-9]+(?:로|길)(?:\s*\d+\s*(?:번길|길))?\s*\d+(?:\s*-\s*\d+)?")
_BLANK = re.compile(r"\s+")
_UNIT_NUMBER = re.compile(r"\s*\d+\s*호\s*$")  # 이름 끝 호수(613 「… 해피하우스 202호」)
# 이름 끝 주택형 목록 괄호(863 「장수북동 (36,46,51)」, 「(36A·46B형)」). 숫자로 시작하는 주택형만
# 늘어놓은 괄호다. 「(1단지)」·「(A1BL)」·「(1,2,3순위)」는 남긴다(다른 단지일 수 있다)
_TYPE = r"\d+(?:\.\d+)?[A-Za-z]?(?:형|㎡)?"
_TRAILING_TYPE_LIST = re.compile(rf"\s*[(（]\s*{_TYPE}(?:\s*[,·/~]\s*{_TYPE})*\s*[)）]\s*$")
_NOTES = {"amount_basis_note"}  # 합칠 때 이어 붙이는 원문 요약 칸
# 인터넷 신청 경로(660 명세 값). 같은 날·시각이면 `CHANNEL=ONLINE` 한 줄로 합친다(691)
_ONLINE_CHANNELS = frozenset({"ONLINE", "ONLINE_PC", "ONLINE_MOBILE"})
# 현장·방문 신청 경로. FE에서 같은 「현장·방문」 탭이라 다른 묶음의 같은 일정은 한 줄로 합친다(839)
_OFFLINE_CHANNELS = frozenset({"ONSITE", "VISIT"})
# 같은 내용인지 볼 때 빼는 칸(식별·근거·원문 표기·순서)
_IDENTITY = {"natural_key", "evidence_clause_ids", "rule_revision", "source_label", "source_order"}
_SCALARS = (
    "tie_breaker",
    "priority_ratio",
    "shortfall_transfer",
    "rejected_transfer",
    "rank_mode",
    "rank_changeable",
    "points_max",
    "waitlist_validity",
)
_TRANSFER_FIELDS = (
    ("shortfall_transfer", "shortfall_transfer_track_id"),
    ("rejected_transfer", "rejected_transfer_track_id"),
)


@dataclass
class NoticeData:
    recruit_units: list[RecruitUnit] = field(default_factory=list)
    supply_allocations: list[SupplyAllocation] = field(default_factory=list)
    rent_conditions: list[RentCondition] = field(default_factory=list)
    schedule_items: list[ScheduleItem] = field(default_factory=list)
    selection_methods: list[SelectionMethod] = field(default_factory=list)
    doc_requirements: list[DocRequirement] = field(default_factory=list)  # notice_docs가 채운다
    conversion_rules: list[ConversionRule] = field(default_factory=list)
    duplicate_restrictions: list[DuplicateRestriction] = field(default_factory=list)
    notice_actions: list[NoticeAction] = field(default_factory=list)
    marks: list[str] = field(default_factory=list)


def finish_notice_data(
    extractions: Sequence[DataExtraction],
    selections: Sequence[tuple[SelectionMethod, str]],
    prep: NoticePrep,
) -> NoticeData:
    """`selections`: (조건 묶음이 낸 선정방식, 경로 표기)."""
    report = NoticeData()
    units, unit_ids = _merge_units(extractions, prep, report)
    unit_keys = {u.recruit_unit_id: u.natural_key for u in units}
    labels = {k: v for e in extractions for k, v in e.track_labels.items()}
    finisher = _Finisher(prep, labels, unit_ids, unit_keys, report)

    allocations = [a for e in extractions for a in finisher.finish_allocation(e.supply_allocations)]
    rents = [finisher.finish_rent(r) for e in extractions for r in e.rent_conditions]
    per_bundle = _promote_apply_schedule(
        [[finisher.finish_schedule(s) for s in e.schedule_items] for e in extractions], report
    )
    items = [item for group in per_bundle for item in _split_bundle_schedules(group)]
    items = _pick_best_schedules(items, report)
    items = _merge_online_channels(items, report)
    items = _merge_offline_channels(items, report)
    items = _drop_covered_schedules(items, report)
    items = [
        item.model_copy(update={"source_order": n})
        for n, item in enumerate(_merge_same_keys(items, "schedule_item_id", report), 1)
    ]
    report.recruit_units = units
    report.supply_allocations = _merge_same_keys(allocations, "supply_allocation_id", report)
    report.rent_conditions = _merge_same_keys(rents, "rent_condition_id", report)
    report.schedule_items = items
    report.selection_methods = _merge_selections(selections, prep, report)
    return report


def _merge_units(
    extractions: Sequence[DataExtraction], prep: NoticePrep, report: NoticeData
) -> tuple[list[RecruitUnit], dict[str, str]]:
    """묶음별 임시 모집단위 → (공고 모집단위, 임시 id → 남긴 id)."""
    group_id = prep.recruit_groups[0].recruit_group_id
    # 모집단위 종류는 공급 틀로 정해진다(P2c, 호별 → 주택군·단지 → 단지·물색 → 지역)
    unit_kind = prep.recruit_units[0].unit_kind
    kept: dict[str, RecruitUnit] = {}
    renamed: dict[str, str] = {}
    by_compact: dict[str, str] = {}  # 정규화 이름표 → 처음 나온 natural_key(863)
    for extraction in extractions:
        for unit in extraction.recruit_units:
            key = by_compact.setdefault(_compact_unit_key(unit), unit.natural_key)
            first = kept.get(key)
            if first is None:
                kept[key] = unit.model_copy(
                    update={"recruit_group_id": group_id, "unit_kind": unit_kind}
                )
                renamed[unit.recruit_unit_id] = unit.recruit_unit_id
                continue
            evidence = list(dict.fromkeys([*first.evidence_clause_ids, *unit.evidence_clause_ids]))
            kept[key] = first.model_copy(update={"evidence_clause_ids": evidence})
            renamed[unit.recruit_unit_id] = first.recruit_unit_id
            report.marks.append(f"P6b 모집단위 {unit.recruit_unit_id} → {first.recruit_unit_id}")
    _drop_bundle_id_units(kept, renamed, report)
    _merge_same_address_units(kept, renamed, report)
    if not kept:
        return list(prep.recruit_units), {}
    _set_stable_unit_ids(kept, renamed)
    return list(kept.values()), renamed


def _compact_unit_key(unit: RecruitUnit) -> str:
    """띄어쓰기와 끝 주택형 괄호를 뺀 이름표(863).

    「통영 안정」=「통영안정」, 「장수북동 (36,46,51)」=「장수북동」. 시·군·구가 다르면 다른 단위다.
    먼저 나온 단위의 이름·natural_key를 남긴다.
    """
    name = _BLANK.sub("", _TRAILING_TYPE_LIST.sub("", unit.name))
    _, _, sigungu = unit.natural_key.partition("|")
    return f"{name}|{_BLANK.sub('', sigungu)}"


def _set_stable_unit_ids(kept: dict[str, RecruitUnit], renamed: dict[str, str]) -> None:
    """남긴 모집단위의 id를 `RU-{공고 버전}-{이름표 해시 8자}`로 다시 붙인다(770).

    임시 id는 문서 해시·묶음 번호·LLM이 낸 순번이라 재추출하면 같은 주택도 id가 바뀐다. 화면이
    이 id로 주택을 찾으므로, 재추출해도 같은 이름표(natural_key)는 같은 id가 되게 한다. 띄어쓰기만
    다른 이름도 같게 보려고 공백을 뺀 이름표를 해시한다. 해시가 겹치면 이름표 순서로 번호를 붙인다.
    """
    new_ids: dict[str, str] = {}
    used: set[str] = set()
    for key in sorted(kept):
        unit = kept[key]
        core = unit.notice_version_id.removeprefix("NV-")
        digest = hashlib.sha1("".join(key.split()).encode()).hexdigest()[:8]
        new_id, n = f"RU-{core}-{digest}", 2
        while new_id in used:
            new_id, n = f"RU-{core}-{digest}-{n}", n + 1
        used.add(new_id)
        new_ids[unit.recruit_unit_id] = new_id
        kept[key] = unit.model_copy(update={"recruit_unit_id": new_id})
    for old, new in renamed.items():
        renamed[old] = new_ids.get(new, new)


def _drop_bundle_id_units(
    kept: dict[str, RecruitUnit], renamed: dict[str, str], report: NoticeData
) -> None:
    """묶음 id가 이름인 모집단위를 빼고 그것을 가리키던 객체를 첫 모집단위로 옮긴다(408, 793).

    공급 배정이 모집단위를 꼭 가리켜야 해서 옮긴다. 진짜 모집단위가 없으면 그대로 둔다.
    """
    wrong = [k for k, u in kept.items() if _BUNDLE_ID_NAME.fullmatch(u.name.strip())]
    target = next((u for k, u in kept.items() if k not in wrong), None)
    if target is None:
        return
    for key in wrong:
        unit = kept.pop(key)
        report.marks.append(
            f"P6b 모집단위 이름이 묶음 id({unit.name}): {unit.recruit_unit_id} → "
            f"{target.recruit_unit_id}"
        )
        for old, new in renamed.items():
            if new == unit.recruit_unit_id:
                renamed[old] = target.recruit_unit_id


def _merge_same_address_units(
    kept: dict[str, RecruitUnit], renamed: dict[str, str], report: NoticeData
) -> None:
    """이름에 든 도로명 주소가 같은 모집단위를 하나로 합친다(596).

    SH 311965는 위치도 절이 「신혼부부 2차 (인수봉로 72길 15-18)」를, 임대가격 표가 「인수봉로
    72길 15-18 해피하우스」를 냈다. 이름이 달라 natural_key로 안 합쳐진다. 쓰이지 않는 단위를 버리면
    안 된다(김제·익산은 그 단위가 단지 이름·위치를 들고 있다). 위치 칸이 더 찬 단위를 남긴다.
    LLM이 호수를 이름에 붙여 호마다 단위를 내면(「… 해피하우스 202호」·「… 303호」, 613) 합친 단위가
    건물 전체이므로 이름에서 호수를 뗀다. 단위 순서는 그대로 둔다.
    """
    groups: dict[str, list[str]] = {}
    for key, unit in kept.items():
        address = _road_address(unit.name)
        if address:
            groups.setdefault(address, []).append(key)
    merged: dict[str, RecruitUnit | None] = {}  # 바뀐 키 → 남긴 단위(합쳐져 사라지면 None)
    for keys in groups.values():
        if len(keys) < 2:
            continue
        units = [kept[k] for k in keys]
        target = max(units, key=lambda u: (bool(u.sido) + bool(u.sigungu), -units.index(u)))
        evidence = [i for u in [target, *units] for i in u.evidence_clause_ids]
        for key, unit in zip(keys, units, strict=True):
            if unit is target:
                continue
            merged[key] = None
            report.marks.append(
                f"P6b 같은 주소 모집단위 {unit.recruit_unit_id}({unit.name}) → "
                f"{target.recruit_unit_id}"
            )
            for old, new in renamed.items():
                if new == unit.recruit_unit_id:
                    renamed[old] = target.recruit_unit_id
        update: dict[str, Any] = {"evidence_clause_ids": list(dict.fromkeys(evidence))}
        numbers = {m.group(0).strip() for u in units if (m := _UNIT_NUMBER.search(u.name))}
        name = _UNIT_NUMBER.sub("", target.name).strip()
        if len(numbers) > 1 and name:
            _, _, rest = target.natural_key.partition("|")
            update |= {"name": name, "natural_key": f"{name}|{rest}"}
            report.marks.append(
                f"P6b 같은 주소 모집단위 이름에서 호수를 뗌: {target.name} → {name}"
            )
        merged[target.natural_key] = target.model_copy(update=update)
    for key in list(kept):
        if key not in merged:
            kept[key] = kept.pop(key)  # 순서를 지키려고 차례대로 뒤에 다시 넣는다
        elif (unit := merged[key]) is not None:
            kept.pop(key)
            kept[unit.natural_key] = unit
        else:
            kept.pop(key)


def _road_address(name: str) -> str | None:
    """이름 속 도로명 주소(「삼양로 123길 40-8」 → 「삼양로123길40-8」). 없으면 None."""
    match = _ROAD_ADDRESS.search(name)
    return _BLANK.sub("", match.group(0)) if match else None


class _Finisher:
    def __init__(
        self,
        prep: NoticePrep,
        labels: dict[str, str],
        unit_ids: dict[str, str],
        unit_keys: dict[str, str],
        report: NoticeData,
    ):
        self.prep = prep
        self.labels = labels
        self.unit_ids = unit_ids
        self.unit_keys = unit_keys
        self.report = report

    def resolve_track(self, object_id: str) -> ApplyTrack | None | str:
        return match_track(self.labels.get(object_id, ""), self.prep)

    def resolve_unit(self, unit_id: str | None) -> tuple[str | None, str | None]:
        """(남긴 모집단위 id, 그 natural_key). 모집단위가 없으면 (None, None)."""
        if unit_id is None:
            return None, None
        kept = self.unit_ids.get(unit_id, unit_id)
        return kept, self.unit_keys.get(kept)

    def finish_allocation(self, allocations: list[SupplyAllocation]) -> list[SupplyAllocation]:
        result = []
        for allocation in allocations:
            object_id = allocation.supply_allocation_id
            track = self.resolve_track(object_id)
            if isinstance(track, str):
                self.report.marks.append(f"P6b {object_id}: 경로 '{track}'를 못 맞춰 버림")
                continue
            unit_id, unit_key = self.resolve_unit(allocation.recruit_unit_id)
            tracks = [track] if track else self.prep.apply_tracks
            group = object_id if len(tracks) > 1 else allocation.allocation_group_id
            for n, each in enumerate(tracks, 1):
                result.append(
                    allocation.model_copy(
                        update={
                            "supply_allocation_id": object_id if n == 1 else f"{object_id}-{n}",
                            "recruit_unit_id": unit_id,
                            "apply_track_id": each.apply_track_id,
                            "allocation_group_id": group,
                            "natural_key": "|".join(
                                [unit_key or "-", allocation.house_type, each.natural_key]
                            ),
                        }
                    )
                )
        return result

    def finish_rent(self, rent: RentCondition) -> RentCondition:
        track = self.resolve_common_track(rent.rent_condition_id)
        unit_id, unit_key = self.resolve_unit(rent.recruit_unit_id)
        parts = [unit_key or COMMON, rent.house_type or "-", rent.applies_if_key]
        return rent.model_copy(
            update={
                "recruit_unit_id": unit_id,
                "apply_track_id": track.apply_track_id if track else None,
                "natural_key": "|".join([*parts, *([track.natural_key] if track else [])]),
            }
        )

    def finish_schedule(self, item: ScheduleItem) -> ScheduleItem:
        track = self.resolve_common_track(item.schedule_item_id)
        parts = [item.event.value, item.applies_if_key]
        if item.event == ScheduleEvent.OTHER:
            # 코드 없는 일정끼리 키가 같으면 한쪽이 버려진다(전북 "대상주택 게시"·"주택열람")
            parts.append("".join(item.source_label.split()).replace("|", ""))
        return item.model_copy(
            update={
                "apply_track_id": track.apply_track_id if track else None,
                "natural_key": "|".join([*parts, *([track.natural_key] if track else [])]),
            }
        )

    def resolve_common_track(self, object_id: str) -> ApplyTrack | None:
        """경로 표기가 있으면 맞춘다. 경로가 1개뿐인 공고는 공통으로 둔다(모든 경로에 같다)."""
        label = self.labels.get(object_id, "")
        if len(self.prep.apply_tracks) == 1 or label.replace(" ", "").upper() in {"", COMMON}:
            return None
        track = match_track(label, self.prep)
        if isinstance(track, str):
            self.report.marks.append(f"P6b {object_id}: 경로 '{track}'를 못 맞춰 공통으로 둠")
            return None
        return track


def _merge_same_keys[
    T: (
        SupplyAllocation,
        RentCondition,
        ScheduleItem,
        DocRequirement,
        ConversionRule,
        DuplicateRestriction,
        NoticeAction,
    )
](objects: list[T], id_field: str, report: NoticeData) -> list[T]:
    """같은 natural_key: 내용이 같으면 앞의 것에 근거를 합치고, 다르면 뒤의 것에 해시를 붙인다."""
    kept: list[T] = []
    first_by_key: dict[str, int] = {}
    for obj in objects:
        key = obj.natural_key
        if key not in first_by_key:
            first_by_key[key] = len(kept)
            kept.append(obj)
            continue
        i = first_by_key[key]
        filled = _fill_missing(kept[i], obj, id_field)
        if filled is not None:
            evidence = list(dict.fromkeys([*kept[i].evidence_clause_ids, *obj.evidence_clause_ids]))
            kept[i] = filled.model_copy(update={"evidence_clause_ids": evidence})
            report.marks.append(f"P6b {getattr(obj, id_field)} → {getattr(kept[i], id_field)}")
            continue
        digest = hashlib.sha256(_body(obj, id_field).encode()).hexdigest()[:8]
        report.marks.append(f"P6b⑤ {key}: 내용이 다른 같은 키라 {digest}를 붙임")
        kept.append(obj.model_copy(update={"natural_key": f"{key}|{digest}"}))
    return kept


def _fill_missing[T: BaseModel](first: T, other: T, id_field: str) -> T | None:
    """두 객체의 값이 부딪히지 않으면(한쪽만 있는 칸뿐이면) 칸을 채워 합친 것. 부딪히면 None.

    같은 임대조건을 금리 절과 임대기간 절이 나눠 싣는다(230 청년 전세임대).
    """
    exclude = {id_field, *_IDENTITY}
    a = first.model_dump(mode="json", exclude=exclude)
    b = other.model_dump(mode="json", exclude=exclude)
    merged: dict[str, Any] = {}
    for name in a:
        left, right = _unknown_as_none(name, a[name]), _unknown_as_none(name, b[name])
        if name in _NOTES and left and right and left != right:
            merged[name] = f"{left} / {right}"
            continue
        if left is not None and right is not None and left != right:
            return None
        merged[name] = left if left is not None else right if right is not None else a[name]
    return first.model_validate({**first.model_dump(mode="json"), **merged})


def _unknown_as_none(name: str, value: Any) -> Any:
    """금액 상태 NOT_STATED(이 절에 금액이 없음)는 합칠 때 값이 없는 것으로 본다."""
    return None if name == "value_status" and value == ValueStatus.NOT_STATED else value


def _promote_apply_schedule(
    groups: list[list[ScheduleItem]], report: NoticeData
) -> list[list[ScheduleItem]]:
    """APPLY 일정이 하나도 없으면 「… 신청일·신청기간」 OTHER 일정 하나를 APPLY로 쓴다(812).

    익산 동호지정 공고는 신청 기간이 따로 없고, 와서 동호를 지정하는 날이 신청이다. LLM은 이를
    OTHER 「동호지정 신청일」로 냈다. BE는 APPLY가 없으면 「일정 미확인」으로 보인다. 맞는 OTHER가
    둘 이상이면 어느 것이 신청인지 모르므로 그대로 둔다.
    """
    items = [item for group in groups for item in group]
    if any(item.event == ScheduleEvent.APPLY for item in items):
        return groups
    candidates = [
        item
        for item in items
        if item.event == ScheduleEvent.OTHER and _APPLY_LIKE_LABEL.search(item.source_label)
    ]
    if len(candidates) != 1:
        return groups
    target = candidates[0]
    # OTHER 키는 「사건|조건|이름[|경로]」다(finish_schedule). 이름 조각을 뺀다
    parts = target.natural_key.split("|")
    promoted = target.model_copy(
        update={
            "event": ScheduleEvent.APPLY,
            "natural_key": "|".join([ScheduleEvent.APPLY.value, parts[1], *parts[3:]]),
        }
    )
    report.marks.append(
        f"P6b {target.schedule_item_id}: APPLY 일정이 없어 "
        f"「{target.source_label}」을 신청 일정으로 씀"
    )
    return [[promoted if item is target else item for item in group] for group in groups]


def _split_bundle_schedules(items: list[ScheduleItem]) -> list[ScheduleItem]:
    """한 칸이 같은 키의 일정을 날짜를 달리해 여럿 실으면 원문 표기를 키에 붙여 모두 남긴다(660).

    인터넷 신청자의 서류제출이 한 표 칸에 인터넷·등기우편·현장제출로 날짜가 다르다(LH 26).
    신청 경로가 같아 키가 같으면 `_pick_best_schedules`가 하나만 남긴다. 근거 조항이 겹치거나,
    조건(`condition`)이 달라 다른 사람의 일정일 때 나눈다(812 익산: 10.15 계약일과 「잔여세대에
    한함」 선착순 계약 10.19~11.12가 다른 조항에 있었다). 일정 그림과 일정 표처럼 근거가 다른
    같은 일정은 지금처럼 하나를 고르고, 날짜가 같으면 합친다.
    """
    first: dict[str, ScheduleItem] = {}
    out: list[ScheduleItem] = []
    for item in items:
        seen = first.setdefault(item.natural_key, item)
        shared = set(seen.evidence_clause_ids) & set(item.evidence_clause_ids)
        other_people = (seen.condition or "") != (item.condition or "")
        if seen is not item and (shared or other_people) and not _is_same_day(seen, item):
            label = "".join(item.source_label.split()).replace("|", "")
            item = item.model_copy(update={"natural_key": f"{item.natural_key}|{label}"})
        out.append(item)
    return out


def _merge_online_channels(items: list[ScheduleItem], report: NoticeData) -> list[ScheduleItem]:
    """인터넷·PC·모바일로만 갈린 같은 일정을 `CHANNEL=ONLINE` 한 줄로 합친다(691).

    동탄 행복주택: 공급일정 표는 `CHANNEL=ONLINE`, 신청방법 절은 `ONLINE_PC`·`ONLINE_MOBILE`로 같은
    인터넷 접수(11.10 10:00~11.12 17:00)를 따로 냈다. 사건·경로·다른 조건(`RANK` 등)·날짜가 같고
    시각이 부딪히지 않아야 합친다(PC 17:00·모바일 24:00처럼 다르면 둔다). 현장·방문 접수는 기간이
    같아도 합치지 않는다. 남길 줄은 `_schedule_score`로 고르고 근거와 빈 시각·단서를 채운다.
    """
    cited = Counter(cid for item in items for cid in set(item.evidence_clause_ids))
    groups: dict[str, list[ScheduleItem]] = {}
    for item in items:
        key = _read_online_key(item.applies_if_key)
        if key is not None:
            parts = item.natural_key.split("|")
            groups.setdefault("|".join([parts[0], key, *parts[2:]]), []).append(item)
    replaced: dict[str, ScheduleItem] = {}
    dropped: set[str] = set()
    for natural_key, group in groups.items():
        best = max(group, key=lambda item: _schedule_score(item, cited))
        same = [i for i in group if i is best or _is_same_time(best, i)]
        if len({i.applies_if_key for i in same}) < 2:
            continue
        evidence = [cid for i in same for cid in i.evidence_clause_ids]
        replaced[best.schedule_item_id] = _fill_same_day(best, same).model_copy(
            update={
                "applies_if_key": natural_key.split("|")[1],
                "natural_key": natural_key,
                "evidence_clause_ids": list(dict.fromkeys(evidence)),
            }
        )
        for item in same:
            if item is not best:
                dropped.add(item.schedule_item_id)
                report.marks.append(
                    f"P6b {item.schedule_item_id}({item.applies_if_key}): 같은 인터넷 접수라 "
                    f"{best.schedule_item_id}에 합침"
                )
    return [
        replaced.get(item.schedule_item_id, item)
        for item in items
        if item.schedule_item_id not in dropped
    ]


def _read_online_key(applies_if_key: str) -> str | None:
    """`CHANNEL=ONLINE_PC,RANK=1` → `CHANNEL=ONLINE,RANK=1`. 인터넷 경로만 있는 키가 아니면 None."""
    return _read_channel_key(applies_if_key, _ONLINE_CHANNELS, "ONLINE")


def _read_channel_key(applies_if_key: str, family: frozenset[str], name_as: str) -> str | None:
    """`CHANNEL` 값이 모두 `family`면 그 값을 `name_as` 하나로 바꾼 키. 아니면 None."""
    channels: set[str] = set()
    others: list[str] = []
    name = ""
    for piece in applies_if_key.split(","):
        key, sep, value = piece.partition("=")
        if sep:
            name = key.strip()
        if name == "CHANNEL":
            channels.add((value if sep else key).strip())
        else:
            others.append(piece.strip())
    if not channels or not channels <= family:
        return None
    return ",".join([f"CHANNEL={name_as}", *others])


def _merge_offline_channels(items: list[ScheduleItem], report: NoticeData) -> list[ScheduleItem]:
    """현장(`ONSITE`)·방문(`VISIT`)으로만 갈린 같은 일정을 한 줄로 합친다(839).

    GH 843 안성공도: 공급일정 표(B08)는 `CHANNEL=ONSITE,RANK=1`, 신청방법 절(B09)은
    `CHANNEL=VISIT,RANK=1`로 같은 현장 접수(11.24 10:00~16:00)를 따로 냈다. 사건·다른 조건(`RANK`
    등)·날짜가 같고 시각이 부딪히지 않으며 **묶음이 달라야** 합친다. 같은 묶음이 두 줄로 냈으면
    원문이 나눈 것으로 보고 둔다. 인터넷과는 합치지 않는다(691). 남길 줄은 `_schedule_score`로
    고르고, 그 줄의 경로 값은 그대로 둔 채 근거와 빈 시각·단서를 채운다.
    """
    cited = Counter(cid for item in items for cid in set(item.evidence_clause_ids))
    groups: dict[str, list[ScheduleItem]] = {}
    for item in items:
        key = _read_channel_key(item.applies_if_key, _OFFLINE_CHANNELS, "OFFLINE")
        if key is not None:
            parts = item.natural_key.split("|")
            groups.setdefault("|".join([parts[0], key, *parts[2:]]), []).append(item)
    replaced: dict[str, ScheduleItem] = {}
    dropped: set[str] = set()
    for group in groups.values():
        best = max(group, key=lambda item: _schedule_score(item, cited))
        bundle = _read_bundle(best.schedule_item_id)
        same = [best] + [
            i
            for i in group
            if i is not best
            and i.applies_if_key != best.applies_if_key
            and _read_bundle(i.schedule_item_id) != bundle
            and _is_same_time(best, i)
        ]
        if len(same) < 2:
            continue
        evidence = [cid for i in same for cid in i.evidence_clause_ids]
        replaced[best.schedule_item_id] = _fill_same_day(best, same).model_copy(
            update={"evidence_clause_ids": list(dict.fromkeys(evidence))}
        )
        for item in same[1:]:
            dropped.add(item.schedule_item_id)
            report.marks.append(
                f"P6b {item.schedule_item_id}({item.applies_if_key}): 같은 현장·방문 접수라 "
                f"{best.schedule_item_id}에 합침"
            )
    return [
        replaced.get(item.schedule_item_id, item)
        for item in items
        if item.schedule_item_id not in dropped
    ]


def _is_same_time(a: ScheduleItem, b: ScheduleItem) -> bool:
    """날짜가 같고, 둘 다 시각이 있는 칸은 시각도 같다."""
    if not _is_same_day(a, b):
        return False
    for name in ("starts_at", "ends_at"):
        mine, theirs = getattr(a, name), getattr(b, name)
        if isinstance(mine, datetime) and isinstance(theirs, datetime) and mine != theirs:
            return False
    return True


def _drop_covered_schedules(items: list[ScheduleItem], report: NoticeData) -> list[ScheduleItem]:
    """다른 묶음에 날짜가 같고 조건이 더 자세한 같은 일정이 있으면 덜 자세한 일정을 뺀다(660).

    일정 개요 절의 「인터넷 청약접수」(ALL)·「청약신청 접수 1순위」(RANK=1)가 일정 표의
    경로·순위별 줄(CHANNEL=ONLINE,RANK=1)과 겹친다(GH 845·843). 덜 자세한 일정의 조건은 모두
    같은 값으로 더 자세한 일정에 있어야 한다. 시작일이 같아야 하고, 덜 자세한 일정에 끝 날짜가
    있으면 끝 날짜도 같아야 한다(접수 기간 전체를 적은 줄은 남긴다). 날짜가 없는 일정은 그대로 둔다.
    """
    dropped: set[str] = set()
    for item in items:
        if item.starts_at is None:
            continue
        mine = _read_conditions(item.applies_if_key)
        for other in items:
            theirs = _read_conditions(other.applies_if_key)
            if (
                other is item
                or other.schedule_item_id in dropped
                or _read_bundle(other.schedule_item_id) == _read_bundle(item.schedule_item_id)
                or other.event != item.event
                or item.apply_track_id not in (None, other.apply_track_id)
                or _day(item.starts_at) != _day(other.starts_at)
                or item.ends_at is not None
                and _day(item.ends_at) != _day(other.ends_at)
                or not set(mine) < set(theirs)
                or any(theirs[k] != v for k, v in mine.items())
            ):
                continue
            dropped.add(item.schedule_item_id)
            report.marks.append(
                f"P6b {item.schedule_item_id}: 더 자세한 {other.schedule_item_id}와 겹쳐 뺌"
            )
            break
    return [item for item in items if item.schedule_item_id not in dropped]


def _read_conditions(applies_if_key: str) -> dict[str, frozenset[str]]:
    """`CHANNEL=ONLINE,RANK=2,3` → {CHANNEL: {ONLINE}, RANK: {2, 3}}. `ALL`이면 빈 dict."""
    conditions: dict[str, set[str]] = {}
    name = ""
    for piece in applies_if_key.split(","):
        key, sep, value = piece.partition("=")
        if sep:
            name = key.strip()
        elif not name:
            continue
        conditions.setdefault(name, set()).add((value if sep else key).strip())
    return {k: frozenset(v) for k, v in conditions.items()}


def _read_bundle(schedule_item_id: str) -> str:
    """`SI-29cf6283-B14-04` → `B14`. 모양이 다르면 id 그대로."""
    match = _SCHEDULE_ID.match(schedule_item_id)
    return match.group(1) if match else schedule_item_id


def _pick_best_schedules(items: list[ScheduleItem], report: NoticeData) -> list[ScheduleItem]:
    """같은 일정(같은 natural_key)을 묶음 둘이 다르게 내면 하나만 쓴다.

    공고 첫머리 일정 그림과 일정 표가 같은 일정을 함께 싣는다. 그림은 파싱 글자가 뒤섞여 날짜를
    다른 일정에 붙이기 쉽다(230 제주 실측: 예비자 순번 발표 12.14를 11.02로 읽음).
    일정 여럿이 한 조항에 몰린 가로 일정표는 칸이 밀리기 쉽다(SH 1쪽 표: 당첨자발표 1.29 → 2.10).
    날짜 있음 → 몰리지 않은 근거 → 표 행 근거 → 시각 있음 → 먼저 나온 것 순으로 고른다(날짜는 812:
    평택 가로 일정표의 신청 11.16이 날짜 없는 「청약 시간」 줄에 졌다). 어느 쪽도 가릴 수 없으면
    표 날짜를 쓰고 버린 후보를 처리 기록에 남긴다. 날짜가 같은 후보의 시각·단서는 살린다.
    내용이 같으면 그대로 둔다(뒤에서 합친다).
    """
    cited = Counter(cid for item in items for cid in set(item.evidence_clause_ids))
    groups: dict[str, list[ScheduleItem]] = {}
    for item in items:
        groups.setdefault(item.natural_key, []).append(item)
    dropped: set[str] = set()
    filled: dict[str, ScheduleItem] = {}
    for key, group in groups.items():
        if len({_body(i, "schedule_item_id") for i in group}) < 2:
            continue
        best = max(group, key=lambda item: _schedule_score(item, cited))
        for item in group:
            if item is not best:
                dropped.add(item.schedule_item_id)
                report.marks.append(
                    f"P6b {key}: {item.schedule_item_id} 대신 {best.schedule_item_id}를 씀"
                )
        filled[best.schedule_item_id] = _fill_same_day(best, group)
    return [
        filled.get(item.schedule_item_id, item)
        for item in items
        if item.schedule_item_id not in dropped
    ]


def _schedule_score(item: ScheduleItem, cited: Counter[str]) -> tuple[bool, bool, bool, bool]:
    has_date = item.starts_at is not None or item.ends_at is not None
    crowded = any(cited[cid] >= _CROWDED_SCHEDULES for cid in item.evidence_clause_ids)
    from_row = any(_ROW_ID.search(cid) for cid in item.evidence_clause_ids)
    has_time = any(isinstance(v, datetime) for v in (item.starts_at, item.ends_at))
    return has_date, not crowded, from_row, has_time


def _fill_same_day(best: ScheduleItem, group: list[ScheduleItem]) -> ScheduleItem:
    """날짜가 같은 후보에만 있는 시각·단서·원문·조건을 고른 후보에 채운다(308340 16:00)."""
    update: dict[str, Any] = {}
    evidence = list(best.evidence_clause_ids)
    for other in group:
        if other is best or not _is_same_day(best, other):
            continue
        before = len(update)
        for name in ("starts_at", "ends_at"):
            mine, theirs = getattr(best, name), getattr(other, name)
            if isinstance(theirs, datetime) and not isinstance(mine, datetime):
                update.setdefault(name, theirs)
        for name in ("time_qualifier", "source_text", "condition"):
            if getattr(best, name) is None and getattr(other, name):
                update.setdefault(name, getattr(other, name))
        if len(update) > before:
            evidence += other.evidence_clause_ids
    if not update:
        return best
    return best.model_copy(update={**update, "evidence_clause_ids": list(dict.fromkeys(evidence))})


def _is_same_day(a: ScheduleItem, b: ScheduleItem) -> bool:
    return _day(a.starts_at) == _day(b.starts_at) and _day(a.ends_at) == _day(b.ends_at)


def _day(value: date | datetime | None) -> date | None:
    return value.date() if isinstance(value, datetime) else value


def _body(obj: BaseModel, id_field: str) -> str:
    data = obj.model_dump(mode="json", exclude={id_field, *_IDENTITY})
    return json.dumps(data, sort_keys=True, ensure_ascii=False)


def _merge_selections(
    selections: Sequence[tuple[SelectionMethod, str]], prep: NoticePrep, report: NoticeData
) -> list[SelectionMethod]:
    merged: dict[str, dict[str, Any]] = {}
    for method, label in selections:
        track = match_track(label, prep)
        if isinstance(track, str):
            report.marks.append(f"P6b④ {method.selection_method_id}: 경로 '{track}'를 못 맞춰 버림")
            continue
        for each in [track] if track else prep.apply_tracks:
            current = merged.get(each.apply_track_id)
            values = method.model_dump(exclude={"selection_method_id", "apply_track_id"})
            if current is None:
                merged[each.apply_track_id] = values
                continue
            current["steps"] = list(dict.fromkeys([*current["steps"], *values["steps"]]))
            current["evidence_clause_ids"] = list(
                dict.fromkeys([*current["evidence_clause_ids"], *values["evidence_clause_ids"]])
            )
            for name in _SCALARS:
                if current[name] is None:
                    current[name] = values[name]
                elif values[name] is not None and values[name] != current[name]:
                    report.marks.append(
                        f"P6b④ {each.apply_track_id} {name}: 묶음끼리 값이 다름(앞의 것을 씀)"
                    )
    return [
        _link_transfers(
            SelectionMethod(
                selection_method_id=f"SM-{track_id.removeprefix('AT-')}",
                apply_track_id=track_id,
                **values,
            ),
            prep.apply_tracks,
            report,
        )
        for track_id, values in merged.items()
    ]


def _link_transfers(
    method: SelectionMethod, tracks: Sequence[ApplyTrack], report: NoticeData
) -> SelectionMethod:
    """전환 원문을 일반공급 경로 id로 잇는다. 못 찾으면 비워 두고 기록한다."""
    track = next(t for t in tracks if t.apply_track_id == method.apply_track_id)
    update: dict[str, str] = {}
    for text_field, id_field in _TRANSFER_FIELDS:
        text = getattr(method, text_field)
        if text is None:
            continue
        target = _find_general_track(track, text, tracks)
        if target is None:
            report.marks.append(f"P6b④ {track.apply_track_id} {text_field}: 전환 경로를 못 찾음")
        else:
            update[id_field] = target.apply_track_id
    return method.model_copy(update=update)


def _find_general_track(
    track: ApplyTrack, text: str, tracks: Sequence[ApplyTrack]
) -> ApplyTrack | None:
    """우선공급 경로이고 원문이 일반공급을 말할 때, 공급대상이 같은 일반공급 경로가 1개면 그 경로.

    같은 조항의 "미달된 계층의 모집호수를 … 전환"은 경로 전환이 아니라 원문 낱말로 거른다.
    """
    if track.supply_class != SupplyClass.PRIORITY or "일반공급" not in text.replace(" ", ""):
        return None
    return find_same_group_general_track(track, tracks)


@dataclass
class AllocationTotalFix:
    supply_allocations: list[SupplyAllocation]
    marks: list[str] = field(default_factory=list)


def drop_whole_unit_allocations(
    allocations: Sequence[SupplyAllocation], totals: Sequence[int]
) -> AllocationTotalFix:
    """공고 배정 합이 공고 합계보다 크면 단지 「전체」 배정 줄을 뺀다(864).

    SH 동작 홀몸어르신(「3개소 총 7세대」)은 개요 표 묶음이 단지마다 「전체」 줄(1·2·4)을, 임대료 표
    묶음이 호별 줄(401호 등)을 따로 배정해 합이 14였다. 묶음마다는 합계 이하라 재추출 검사
    (`checks.validate_allocation_total`)에 걸리지 않는다. 「전체」 줄을 빼고 남은 합이 0보다 크고
    합계 이하일 때만 뺀다(호별 줄이 주택형·호수를 더 자세히 갖는다). 합계는 가장 큰 값을 쓴다.
    """
    fix = AllocationTotalFix(list(allocations))
    if not totals or sum_allocation_units(allocations) <= max(totals):
        return fix
    rest = [a for a in allocations if _BLANK.sub("", a.house_type) != WHOLE_HOUSE_TYPE]
    rest_total = sum_allocation_units(rest)
    if len(rest) == len(allocations) or not 0 < rest_total <= max(totals):
        return fix
    fix.supply_allocations = rest
    fix.marks.append(
        f"P6b 배정 합 {sum_allocation_units(allocations)} > 공고 합계 {max(totals)}: "
        f"「전체」 배정 {len(allocations) - len(rest)}줄을 뺌(남은 합 {rest_total})"
    )
    return fix


# 표 행의 「칸: 값」(878). 「공급호수 [건설 호수: 470 | … | 예비자 모집호수: 40]」처럼 묶음 머리는
# 「[」 앞이라 칸 이름에 들지 않는다
_CELL = re.compile(r"([^|:\[\]]{1,40}?)\s*[:：]\s*(\d[\d,]*)\s*(?:호|세대|명)?\s*(?=[\]|]|$)")
# 모집호수가 아닌 칸: 건설호수, 현재 공가 호수, 단지 세대수(「세대수」 칸 하나)
_BUILT_CELL = re.compile(r"건설|공가|^세대\s*수$")


def align_waitlist_allocations(
    allocations: Sequence[SupplyAllocation], clause_texts: dict[str, str]
) -> AllocationTotalFix:
    """건설호수·공가 호수를 공급 호수로 뽑은 예비입주자 모집 배정의 호수를 예비 호수로 바꾼다(878).

    예비입주자만 모으는 공고는 공급 호수에도 모집 예비자 수를 둔다(BE·화면이 공급 호수 합을
    「전체 모집호수」로 쓴다). 그런데 표의 건설호수·세대수·현재 공가 호수 칸을 공급 호수로 뽑아
    밀양 21041은 447호(세대수), 안성공도 843은 1,039호(건설호수)로 나왔다. 근거 행에서 공급 호수와
    같은 값의 칸이 모두 그런 칸이고 예비 호수가 있으면 바꾼다. 예비 호수가 없으면 표시만 남긴다.
    """
    fix = AllocationTotalFix([])
    for allocation in allocations:
        labels = [
            _BLANK.sub(" ", m.group(1)).strip()
            for cid in allocation.evidence_clause_ids
            for m in _CELL.finditer(clause_texts.get(cid, ""))
            if int(m.group(2).replace(",", "")) == allocation.units
        ]
        if not labels or not all(_BUILT_CELL.search(label) for label in labels):
            fix.supply_allocations.append(allocation)
            continue
        if not allocation.waitlist_units:
            fix.supply_allocations.append(allocation)
            fix.marks.append(
                f"P6b {allocation.supply_allocation_id}: 공급 호수 {allocation.units}가 "
                f"「{labels[0]}」 칸 값인데 예비 호수가 없어 그대로 둠"
            )
            continue
        fix.supply_allocations.append(
            allocation.model_copy(update={"units": allocation.waitlist_units})
        )
        fix.marks.append(
            f"P6b {allocation.supply_allocation_id}: 공급 호수 {allocation.units}가 "
            f"「{labels[0]}」 칸 값이라 예비 호수 {allocation.waitlist_units}로 바꿈"
        )
    return fix

"""데이터 묶음의 LLM 출력(`LLMDataExtraction`) → 모집단위·공급 배정·임대조건·일정(230).

`convert.py`와 같은 검사(SCHEMA_INVALID·NO_EVIDENCE)를 하고, 숫자·날짜 원문 대조는 검증
(`validate/checks.validate_data_values`)이 같은 자리에 꽂는다.
- 경로·모집단위는 아직 공고 단위로 맞추지 않았다. 경로가 필수인 공급 배정은 `PENDING_TRACK_ID`를
  넣고, 경로 표기는 `track_labels`에 둔다. 모집단위 참조는 이 묶음의 임시 모집단위 id다.
  P6b(`validate/notice_data.py`)가 경로 id·모집단위 id·natural_key를 확정한다.
- 모집 구분은 P2c의 "전체" 1개를 쓴다(`recruit_group_id`는 P6b가 넣는다).
"""

import logging
import re
from dataclasses import dataclass, field
from datetime import date
from typing import Any

from pydantic import ValidationError

from oinkoink_ai.extract.bundles import Bundle
from oinkoink_ai.extract.convert import (
    PENDING_TRACK_ID,
    ObjectFailure,
    _find_hash_prefix,
    _normalize_track,
    _summarize_error,
)
from oinkoink_ai.extract.llm_models import (
    LLMDataExtraction,
    LLMRecruitUnit,
    LLMRentCondition,
    LLMScheduleItem,
    LLMSupplyAllocation,
)
from oinkoink_ai.schema.codes import FailureReason, TimeQualifier
from oinkoink_ai.schema.models import RecruitUnit, RentCondition, ScheduleItem, SupplyAllocation

PENDING_GROUP_ID = "RG-PENDING"
CRITERIA_DEFAULT = "DEFAULT"
WHOLE_HOUSE_TYPE = "전체"
ALWAYS = "ALL"
_HAS_OFFSET = re.compile(r"(?:Z|[+-]\d{2}:?\d{2})$")
logger = logging.getLogger(__name__)
# 일정의 신청 경로(API 명세 A16 `appliesIf`). 같은 뜻의 다른 표기는 명세 값으로 바꾼다(660)
CHANNELS = frozenset({"ONLINE", "ONLINE_PC", "ONLINE_MOBILE", "ONSITE", "VISIT"})
_CHANNEL_ALIASES = {
    "INTERNET": "ONLINE",
    "PC": "ONLINE_PC",
    "INTERNET_PC": "ONLINE_PC",
    "MOBILE": "ONLINE_MOBILE",
    "INTERNET_MOBILE": "ONLINE_MOBILE",
}
_DATE_TIME = re.compile(r"^\d{4}-(\d{2})-(\d{2})T(\d{2}):(\d{2})")


def _find_time_qualifier(text: str, item: LLMScheduleItem) -> TimeQualifier | None:
    """하루짜리 일정의 "9. 21.(월) 16시 이후"·"2027.01.21. 16:00 이후"를 입력 원문에서 찾는다."""
    found = _DATE_TIME.match(item.starts_at.strip())
    if found is None or item.ends_at.strip():
        return None
    month, day, hour, minute = (int(n) for n in found.groups())
    clock = rf"0?{hour}\s*(?::\s*{minute:02d}|시(?:\s*{minute}\s*분)?)"
    if minute == 0:
        clock = rf"0?{hour}\s*(?::\s*00|시)"
    mention = re.search(
        rf"(?<!\d)0?{month}\s*[.월]\s*0?{day}(?!\d)\D{{0,16}}(?<!\d){clock}\s*(이후|까지)", text
    )
    if mention is None:
        return None
    return TimeQualifier.AFTER if mention.group(1) == "이후" else TimeQualifier.BEFORE


@dataclass
class ConvertedData:
    recruit_units: list[RecruitUnit] = field(default_factory=list)
    supply_allocations: list[SupplyAllocation] = field(default_factory=list)
    rent_conditions: list[RentCondition] = field(default_factory=list)
    schedule_items: list[ScheduleItem] = field(default_factory=list)
    unextracted: list[str] = field(default_factory=list)
    failures: list[ObjectFailure] = field(default_factory=list)
    keys: dict[str, str] = field(default_factory=dict)  # 스키마 id → LLM 임시 키
    track_labels: dict[str, str] = field(default_factory=dict)  # 객체 id → 경로 표기

    @property
    def object_count(self) -> int:
        return (
            len(self.recruit_units)
            + len(self.supply_allocations)
            + len(self.rent_conditions)
            + len(self.schedule_items)
        )


def convert_data_extraction(
    extraction: LLMDataExtraction, bundle: Bundle, *, notice_version_id: str, notice_date: date
) -> ConvertedData:
    """id는 `RU-{해시 8자}-{묶음 id}-{nn}` 꼴의 임시 id다(`convert_extraction`과 같다)."""
    prefix = f"{_find_hash_prefix(bundle)}-{bundle.bundle_id}"
    converter = _DataConverter(bundle, notice_version_id, notice_date)
    result = converter.result
    result.unextracted = list(extraction.unextracted)
    for n, unit in enumerate(extraction.recruit_units, 1):
        converter.add_recruit_unit(unit, f"RU-{prefix}-{n:02d}")
    for n, allocation in enumerate(extraction.supply_allocations, 1):
        converter.add_supply_allocation(allocation, f"SA-{prefix}-{n:02d}")
    for n, rent in enumerate(extraction.rent_conditions, 1):
        converter.add_rent_condition(rent, f"RC-{prefix}-{n:02d}")
    for n, item in enumerate(extraction.schedule_items, 1):
        converter.add_schedule_item(item, f"SI-{prefix}-{n:02d}", n)
    return result


def _with_kst(text: str) -> str | None:
    """일정 시각은 한국 시각이다. 시간대 없이 오면 +09:00을 붙인다(날짜만이면 그대로)."""
    text = text.strip()
    if not text:
        return None
    if "T" in text and not _HAS_OFFSET.search(text):
        return f"{text}+09:00"
    return text


class _DataConverter:
    def __init__(self, bundle: Bundle, notice_version_id: str, notice_date: date):
        self.bundle = bundle
        self.notice_version_id = notice_version_id
        self.notice_date = notice_date
        self.result = ConvertedData()
        self.unit_ids: dict[str, str] = {}  # LLM 키 → 임시 모집단위 id
        self.unit_keys: dict[str, str] = {}  # 임시 모집단위 id → natural_key

    def fail(self, key: str, reason: FailureReason, detail: str) -> None:
        self.result.failures.append(ObjectFailure(key, reason, detail))

    def add_recruit_unit(self, unit: LLMRecruitUnit, unit_id: str) -> None:
        if unit.key in self.unit_ids:
            self.fail(unit.key, FailureReason.SCHEMA_INVALID, "같은 임시 키가 두 번 나옴")
            return
        natural_key = f"{unit.name.strip()}|{unit.sigungu.strip() or '-'}"
        values = {
            "recruit_unit_id": unit_id,
            "notice_version_id": self.notice_version_id,
            "recruit_group_id": PENDING_GROUP_ID,
            "unit_kind": unit.unit_kind,
            "name": unit.name.strip(),
            "sido": unit.sido.strip() or None,
            "sigungu": unit.sigungu.strip() or None,
            "criteria_group": CRITERIA_DEFAULT,
            "evidence_clause_ids": self.filter_evidence(unit.key, unit.evidence_clause_ids),
            "natural_key": natural_key,
        }
        if self.build(unit.key, unit_id, RecruitUnit, values, self.result.recruit_units):
            self.unit_ids[unit.key] = unit_id
            self.unit_keys[unit_id] = natural_key

    def add_supply_allocation(self, allocation: LLMSupplyAllocation, allocation_id: str) -> None:
        key = allocation.key
        unit_id = self.find_unit(key, allocation.recruit_unit_key)
        house_type = allocation.house_type.strip() or WHOLE_HOUSE_TYPE
        track = _normalize_track(allocation.apply_track_label)
        units = self.parse_int(key, allocation.units, "units")
        waitlist = self.parse_int(key, allocation.waitlist_units, "waitlist_units")
        # 예비입주자만 모집하면 공급 호수도 모집 예비자 수다. 비우거나 0이면 예비 호수를 쓴다(879)
        if not units and waitlist:
            units = waitlist
        values = {
            "supply_allocation_id": allocation_id,
            "notice_version_id": self.notice_version_id,
            "recruit_unit_id": unit_id,
            "house_type": house_type,
            "apply_track_id": PENDING_TRACK_ID,
            "units": units,
            "waitlist_units": waitlist,
            "evidence_clause_ids": self.filter_evidence(key, allocation.evidence_clause_ids),
            "natural_key": f"{self.unit_keys.get(unit_id or '', '-')}|{house_type}|{track}",
        }
        if self.build(key, allocation_id, SupplyAllocation, values, self.result.supply_allocations):
            self.result.track_labels[allocation_id] = allocation.apply_track_label

    def add_rent_condition(self, rent: LLMRentCondition, rent_id: str) -> None:
        key = rent.key
        unit_id = self.find_unit(key, rent.recruit_unit_key)
        applies_if = rent.applies_if_key.strip().replace("|", ",") or ALWAYS
        breakdown = None
        if rent.down_payment.strip() or rent.balance.strip():
            breakdown = {
                "down_payment": self.parse_int(key, rent.down_payment, "down_payment"),
                "balance": self.parse_int(key, rent.balance, "balance"),
            }
        market = None
        if rent.market_rate_min.strip():
            market = {
                "min": self.parse_ratio(key, rent.market_rate_min),
                "max": self.parse_ratio(key, rent.market_rate_max or rent.market_rate_min),
                "source_text": rent.market_rate_text,
            }
        lease = {
            "initial_years": self.parse_int(key, rent.lease_initial_years, "lease_initial_years"),
            "renewals": self.parse_int(key, rent.lease_renewals, "lease_renewals"),
            "max_years": self.parse_int(key, rent.lease_max_years, "lease_max_years"),
            "note": rent.lease_note or None,
        }
        unit_key = self.unit_keys.get(unit_id or "", "COMMON")
        deposit = self.parse_int(key, rent.deposit, "deposit")
        values = {
            "rent_condition_id": rent_id,
            "notice_version_id": self.notice_version_id,
            "attach_kind": rent.attach_kind,
            "recruit_unit_id": unit_id,
            "house_type": rent.house_type.strip() or None,
            "applies_if_key": applies_if,
            "rent_structure": rent.rent_structure,
            "deposit": deposit,
            "monthly_rent": self.parse_int(key, rent.monthly_rent, "monthly_rent"),
            "deposit_breakdown": breakdown,
            **self.parse_conversion_endpoints(key, rent, deposit),
            "market_rate_ratio": market,
            "lease_term": lease if any(v is not None for v in lease.values()) else None,
            "value_status": rent.value_status,
            "amount_basis_date": self.notice_date,
            "amount_basis_note": rent.amount_basis_note or None,
            "evidence_clause_ids": self.filter_evidence(key, rent.evidence_clause_ids),
            "natural_key": f"{unit_key}|{rent.house_type.strip() or '-'}|{applies_if}",
        }
        if self.build(key, rent_id, RentCondition, values, self.result.rent_conditions):
            self.result.track_labels[rent_id] = rent.apply_track_label

    def add_schedule_item(self, item: LLMScheduleItem, item_id: str, order: int) -> None:
        key = item.key
        # 구분자가 섞이면 같은 일정이 안 합쳐진다(308340 CHANNEL=ONLINE;RANK=1)
        applies_if = re.sub(r"\s*[|;]\s*", ",", item.applies_if_key.strip()) or ALWAYS
        applies_if = _normalize_schedule_key(applies_if, key)
        relative = None
        if item.relative_anchor_event.strip():
            relative = {
                "anchor_event": item.relative_anchor_event,
                "min_value": self.parse_int(key, item.relative_min, "relative_min"),
                "max_value": self.parse_int(key, item.relative_max, "relative_max"),
                "unit": item.relative_unit,
            }
        has_date = bool(item.starts_at.strip() or item.ends_at.strip())
        values = {
            "schedule_item_id": item_id,
            "notice_version_id": self.notice_version_id,
            "event": item.event,
            "applies_if_key": applies_if,
            # 날짜 없는 FIXED는 확정 일정으로 쓸 수 없다("계약일부터 60일 이내"를 FIXED로 낸 사례)
            "date_status": "TBD"
            if item.date_status == "FIXED" and not has_date
            else item.date_status,
            "starts_at": _with_kst(item.starts_at),
            "ends_at": _with_kst(item.ends_at),
            "relative_period": relative,
            "time_qualifier": _find_time_qualifier(self.bundle.text, item),
            # 날짜가 있으면 원문 문구가 시각 단서("16:00 이후")뿐이라 쓰지 않는다
            "source_text": None if has_date else item.source_text.strip() or None,
            "condition": item.condition.strip() or None,
            "source_order": order,
            "source_label": item.source_label,
            "evidence_clause_ids": self.filter_evidence(key, item.evidence_clause_ids),
            "natural_key": f"{item.event}|{applies_if}",
        }
        if self.build(key, item_id, ScheduleItem, values, self.result.schedule_items):
            self.result.track_labels[item_id] = item.apply_track_label

    def find_unit(self, key: str, unit_key: str) -> str | None:
        if not unit_key.strip():
            return None
        unit_id = self.unit_ids.get(unit_key.strip())
        if unit_id is None:
            self.fail(key, FailureReason.SCHEMA_INVALID, f"없는 모집단위 키 {unit_key}")
        return unit_id

    def build(
        self, key: str, object_id: str, model: type, values: dict[str, Any], into: list
    ) -> bool:
        try:
            into.append(model(**values))
        except ValidationError as error:
            self.fail(key, FailureReason.SCHEMA_INVALID, _summarize_error(error))
            return False
        self.result.keys[object_id] = key
        return True

    def filter_evidence(self, key: str, clause_ids: list[str]) -> list[str]:
        kept = list(dict.fromkeys(i for i in clause_ids if i in self.bundle.evidence_ids))
        missing = [i for i in clause_ids if i not in self.bundle.evidence_ids]
        if missing or not kept:
            self.fail(key, FailureReason.NO_EVIDENCE, f"없는 근거 id {missing or '(비어 있음)'}")
        return kept

    def parse_conversion_endpoints(
        self, key: str, rent: LLMRentCondition, deposit: int | None
    ) -> dict[str, int | None]:
        """「최대 전환 시」 끝점("보증금/월임대료")을 증액(max)·감액(min)으로 나눈다(754).

        LLM이 칸을 바꿔 쓰면(증액 칸에 기본 보증금보다 작은 보증금) 기본 보증금과 비교해
        방향을 바로잡는다. 보증금 끝점이 기본 보증금과 같거나 비교할 수 없으면 받은 칸 그대로 둔다.
        """
        pairs = [
            (
                *self.parse_endpoint(key, rent.conversion_increase_end, "conversion_increase_end"),
                "max",
            ),
            (
                *self.parse_endpoint(key, rent.conversion_decrease_end, "conversion_decrease_end"),
                "min",
            ),
        ]
        endpoints: dict[str, tuple[int | None, int | None]] = {
            "max": (None, None),
            "min": (None, None),
        }
        for end_deposit, end_rent, side in pairs:
            if end_deposit is None and end_rent is None:
                continue
            if deposit is not None and end_deposit is not None and end_deposit != deposit:
                side = "max" if end_deposit > deposit else "min"
            if endpoints[side] != (None, None):
                side = "min" if side == "max" else "max"
            endpoints[side] = (end_deposit, end_rent)
        return {
            "max_conversion_deposit": endpoints["max"][0],
            "max_conversion_rent": endpoints["max"][1],
            "min_conversion_deposit": endpoints["min"][0],
            "min_conversion_rent": endpoints["min"][1],
        }

    def parse_endpoint(self, key: str, text: str, name: str) -> tuple[int | None, int | None]:
        """ "26,080,000/64,590" → (26080000, 64590). 한쪽이 비면 None, "/"가 없으면 보증금만이다."""
        deposit_text, _, rent_text = text.partition("/")
        return (
            self.parse_int(key, deposit_text, f"{name} 보증금"),
            self.parse_int(key, rent_text, f"{name} 월임대료"),
        )

    def parse_int(self, key: str, text: str, name: str) -> int | None:
        cleaned = text.strip().replace(",", "")
        if not cleaned:
            return None
        try:
            value = float(cleaned)
        except ValueError:
            self.fail(key, FailureReason.SCHEMA_INVALID, f"{name} 값 {text!r}이 숫자가 아님")
            return None
        if not value.is_integer():
            self.fail(key, FailureReason.SCHEMA_INVALID, f"{name} 값 {text!r}이 정수가 아님")
        return int(value)

    def parse_ratio(self, key: str, text: str) -> float | None:
        """시세 대비 비율(소수). LLM이 %로 내면(230 제주 실측 "40") 100으로 나눈다."""
        try:
            value = float(text.strip().rstrip("%"))
        except ValueError:
            self.fail(key, FailureReason.SCHEMA_INVALID, f"비율 값 {text!r}이 숫자가 아님")
            return None
        return round(value / 100, 4) if value > 1 else value


def _normalize_schedule_key(applies_if: str, key: str) -> str:
    """`CHANNEL`·`INCOME` 값을 명세 값으로 맞춘다(660).

    신청 경로가 아닌 값(등기우편·전자계약 등)은 그 조각만 뺀다. 소득 구간은 `LE50`·`50TO70`·`GT70`
    꼴로 바꾼다(GMS가 `50_BELOW`·`50_70`으로 낸 일이 있다, GH 845).
    `applies_if_key`는 쉼표로 잇고, `=` 없는 조각은 앞 키의 값이다(`RANK=2,3`).
    """
    if "CHANNEL" not in applies_if and "INCOME" not in applies_if:
        return applies_if
    parts: list[str] = []
    current = ""
    for piece in applies_if.split(","):
        name, sep, value = piece.partition("=")
        if sep:
            current = name.strip()
        if current == "INCOME":
            income = _normalize_income((value if sep else name).strip().upper())
            parts.append(f"INCOME={income}" if sep else income)
            continue
        if current != "CHANNEL":
            parts.append(piece)
            continue
        raw = (value if sep else name).strip().upper()
        channel = _CHANNEL_ALIASES.get(raw, raw)
        if channel not in CHANNELS:
            logger.warning("일정 %s: 신청 경로가 아닌 CHANNEL=%s를 뺀다", key, raw)
            continue
        if not any(p.startswith("CHANNEL=") for p in parts):
            parts.append(f"CHANNEL={channel}")
        elif f"CHANNEL={channel}" not in parts and channel not in parts:
            parts.append(channel)
    return ",".join(parts) or ALWAYS


def _normalize_income(value: str) -> str:
    """`50_BELOW`·`UNDER50` → `LE50`, `50_70` → `50TO70`, `70_OVER` → `GT70`. 모르는 꼴은 그대로."""
    numbers = re.findall(r"\d+", value)
    words = re.sub(r"[\d_\s%]", "", value)
    if len(numbers) == 2 and words in ("", "TO"):
        return f"{numbers[0]}TO{numbers[1]}"
    if len(numbers) == 1 and words in ("LE", "BELOW", "UNDER", "LTE"):
        return f"LE{numbers[0]}"
    if len(numbers) == 1 and words in ("GT", "ABOVE", "OVER"):
        return f"GT{numbers[0]}"
    return value

"""물색형 금액 기준 출력 → 값참조표·임대조건 메모(395).

A19(`JeonseEstimateCalculator`)가 읽는 모양에 맞춘다.
- 표: 경로마다 1개. `natural_key`는 `{표 종류}|{경로 키}`, 축은 `region`·`occupants`·
  `support_amount`.
- 메모: 산식과 끝수 처리를 계산기 형식으로 쓰고, "우대"라는 말을 넣지 않는다(있으면 계산기가 거절).
  우대금리는 입력에 없어 계산에 쓰지 않고 `OTHER` 표에 근거로 남긴다.
- 원문이 끝수 처리를 말하지 않으면 공고의 계산 예시와 맞을 때만 정한다. 정하지 못하면 메모를 그대로
  두어 A19는 `CRITERIA_MISSING`이다.
- 본인 부담이 비율이면(든든 "전세보증금의 20%") 임대조건에 금액이 없어 메모를 바꾸지 않는다.
"""

from __future__ import annotations

import json
import re
from collections.abc import Sequence
from dataclasses import dataclass, field
from decimal import ROUND_FLOOR, Decimal, InvalidOperation
from itertools import product
from typing import Any

from pydantic import ValidationError

from oinkoink_ai.extract.bundles import Bundle
from oinkoink_ai.extract.convert import (
    ConvertedBundle,
    ObjectFailure,
    _Converter,
    _find_hash_prefix,
    _summarize_error,
)
from oinkoink_ai.extract.llm_models import LLMJeonseExtraction, LLMJeonseTable, LLMRentExample
from oinkoink_ai.schema.codes import (
    FailureReason,
    LookupTableKind,
    LookupTableOrigin,
    RentStructure,
    ValueStatus,
)
from oinkoink_ai.schema.models import ApplyTrack, LookupTable, RentCondition

_UNITS = {
    LookupTableKind.SUPPORT_LIMIT: "KRW",
    LookupTableKind.SELF_PAYMENT: "KRW",
    LookupTableKind.LEASE_INTEREST_RATE: "percent",
}
_AXES = {
    LookupTableKind.SUPPORT_LIMIT: {"region", "occupants"},
    LookupTableKind.SELF_PAYMENT: {"region", "occupants"},
    LookupTableKind.LEASE_INTEREST_RATE: {"support_amount"},
}
_REGIONS = frozenset({"CAPITAL", "METRO", "PROVINCE"})
_OCCUPANTS = re.compile(r"\d+\+?")
_SUPPORT_AMOUNT = re.compile(r"<=\d+|>\d+|\d+-\d+")
_MIN_LIMIT = 1_000_000
_MAX_RATE = 20
_FORMULA = "월임대료 = (전세보증금 - 임대보증금) × 연이율 ÷ 12"
_ROUNDING_TEXTS = {
    "FLOOR_WON": "원 미만 절사",
    "FLOOR_10_WON": "10원 미만 절사",
    "FLOOR_100_WON": "100원 미만 절사",
    "ROUND_WON": "원 미만 반올림",
}
_ROUNDING_UNITS = (("FLOOR_WON", 1), ("FLOOR_10_WON", 10), ("FLOOR_100_WON", 100))
PREFERENTIAL_TABLE_KEY = "JEONSE_PREFERENTIAL"


@dataclass
class ConvertedJeonse:
    tables: list[LookupTable] = field(default_factory=list)
    preferential: LookupTable | None = None
    has_formula: bool = False
    rounding: str | None = None
    evidence_clause_ids: list[str] = field(default_factory=list)
    failures: list[ObjectFailure] = field(default_factory=list)


@dataclass
class JeonseValues:
    lookup_tables: list[LookupTable]
    rent_conditions: list[RentCondition]
    marks: list[str] = field(default_factory=list)


def convert_jeonse_extraction(
    extraction: LLMJeonseExtraction, bundle: Bundle, *, notice_version_id: str
) -> ConvertedJeonse:
    result = ConvertedJeonse()
    scratch = ConvertedBundle(failures=result.failures)
    common = _Converter(bundle, scratch, {}, {})
    prefix = f"{_find_hash_prefix(bundle)}-{bundle.bundle_id}"
    kinds: set[str] = set()
    for n, table in enumerate(extraction.tables, 1):
        table_id = f"LT-{prefix}-{n:02d}"
        kind = table.table_kind.strip().upper()
        if kind in kinds:
            _fail(result, table_id, f"{kind} 표가 둘이다")
            continue
        kinds.add(kind)
        built = _build_table(table, kind, table_id, notice_version_id, common, result)
        if built is not None:
            result.tables.append(built)
    result.preferential = _build_preferential(
        extraction, f"LT-{prefix}-P", notice_version_id, common, result
    )
    result.has_formula = extraction.formula_matches.strip().upper() == "YES"
    result.rounding = _find_rounding(extraction.rounding, extraction.examples)
    result.evidence_clause_ids = (
        common.filter_evidence(
            "JEONSE", [c for e in extraction.examples for c in e.evidence_clause_ids]
        )
        if extraction.examples
        else []
    )
    return result


def set_jeonse_criteria(
    converted: ConvertedJeonse,
    tracks: Sequence[ApplyTrack],
    rent_conditions: Sequence[RentCondition],
) -> JeonseValues:
    """표를 경로마다 나누고, 계산할 수 있는 임대조건의 메모를 계산기 형식으로 바꾼다."""
    tables: list[LookupTable] = []
    for table in converted.tables:
        for n, track in enumerate(tracks, 1):
            tables.append(
                table.model_copy(
                    update={
                        "lookup_table_id": f"{table.lookup_table_id}-{n}",
                        "natural_key": f"{table.table_kind.value}|{track.natural_key}",
                    }
                )
            )
    if converted.preferential is not None:
        tables.append(converted.preferential)
    values = JeonseValues(lookup_tables=tables, rent_conditions=list(rent_conditions))
    note = _build_note(converted)
    if note is None:
        values.marks.append(
            f"P6b 전세 산식 없음: 산식 {converted.has_formula}, 끝수 {converted.rounding}"
        )
        return values
    values.rent_conditions = [_set_note(rent, note, converted) for rent in rent_conditions]
    return values


def _set_note(rent: RentCondition, note: str, converted: ConvertedJeonse) -> RentCondition:
    if (
        rent.rent_structure != RentStructure.SUPPORT_LIMIT
        or rent.value_status != ValueStatus.PRESENT
        or rent.applies_if_key != "ALL"
        or rent.deposit is None
    ):
        return rent
    evidence = list(dict.fromkeys([*rent.evidence_clause_ids, *converted.evidence_clause_ids]))
    return rent.model_copy(update={"amount_basis_note": note, "evidence_clause_ids": evidence})


def _build_note(converted: ConvertedJeonse) -> str | None:
    if not converted.has_formula or converted.rounding is None:
        return None
    return f"{_FORMULA}. {_ROUNDING_TEXTS[converted.rounding]}"


def _build_table(
    table: LLMJeonseTable,
    kind: str,
    table_id: str,
    notice_version_id: str,
    common: _Converter,
    result: ConvertedJeonse,
) -> LookupTable | None:
    try:
        table_kind = LookupTableKind(kind)
        expected_unit = _UNITS[table_kind]
    except (ValueError, KeyError):
        _fail(result, table_id, f"표 종류 {kind!r}")
        return None
    axes = _load_json(table.axes_json)
    cells = _load_json(table.cells_json)
    problem = _find_table_problem(table_kind, table.unit.strip(), expected_unit, axes, cells)
    if problem is not None:
        _fail(result, table_id, problem)
        return None
    evidence = common.filter_evidence(table_id, table.evidence_clause_ids)
    return _validate_table(
        result,
        {
            "lookup_table_id": table_id,
            "notice_version_id": notice_version_id,
            "table_kind": table_kind,
            "source_clause_ids": evidence,
            "axes": axes,
            "cells": cells,
            "unit": expected_unit,
            "origin": LookupTableOrigin.IN_NOTICE,
            "source_label": table.source_label.strip() or kind,
            "evidence_clause_ids": evidence,
            "natural_key": kind,
        },
    )


def _build_preferential(
    extraction: LLMJeonseExtraction,
    table_id: str,
    notice_version_id: str,
    common: _Converter,
    result: ConvertedJeonse,
) -> LookupTable | None:
    rates = {
        r.label.strip().replace("|", "/"): r.rate_point.strip()
        for r in extraction.preferential_rates
    }
    if not rates:
        return None
    cells: dict[str, float] = {}
    for label, text in rates.items():
        rate = _parse_number(text)
        if not label or rate is None or not 0 < rate <= _MAX_RATE:
            _fail(result, table_id, f"우대금리 {label!r} {text!r}")
            return None
        cells[label] = rate
    evidence = common.filter_evidence(
        table_id, [c for r in extraction.preferential_rates for c in r.evidence_clause_ids]
    )
    return _validate_table(
        result,
        {
            "lookup_table_id": table_id,
            "notice_version_id": notice_version_id,
            "table_kind": LookupTableKind.OTHER,
            "source_clause_ids": evidence,
            "axes": [{"name": "preferential", "values": list(cells)}],
            "cells": cells,
            "unit": "percentage_point",
            "origin": LookupTableOrigin.IN_NOTICE,
            "source_label": "우대금리",
            "evidence_clause_ids": evidence,
            "natural_key": f"{LookupTableKind.OTHER.value}|{PREFERENTIAL_TABLE_KEY}",
        },
    )


def _validate_table(result: ConvertedJeonse, values: dict[str, Any]) -> LookupTable | None:
    try:
        return LookupTable.model_validate(values)
    except ValidationError as error:
        _fail(result, values["lookup_table_id"], _summarize_error(error))
        return None


def _find_table_problem(
    kind: LookupTableKind, unit: str, expected_unit: str, axes: Any, cells: Any
) -> str | None:
    if unit != expected_unit:
        return f"단위는 {expected_unit}다: {unit!r}"
    if not isinstance(axes, list) or not axes or not isinstance(cells, dict):
        return "axes_json은 축 목록, cells_json은 객체다"
    keys = []
    for axis in axes:
        if not isinstance(axis, dict) or not isinstance(axis.get("values"), list):
            return f"축 모양: {axis!r}"
        problem = _find_axis_problem(kind, axis["name"], [str(v) for v in axis["values"]])
        if problem is not None:
            return problem
        keys.append([str(v) for v in axis["values"]])
    expected = {"|".join(parts) for parts in product(*keys)}
    if set(cells) != expected:
        missing, extra = sorted(expected - set(cells)), sorted(set(cells) - expected)
        return f"셀 키가 축과 다르다: 빠짐 {missing}, 남음 {extra}"
    for key, value in cells.items():
        if not _is_valid_cell(kind, value):
            return f"셀 값: {key}={value!r}"
    return None


def _find_axis_problem(kind: LookupTableKind, name: Any, values: list[str]) -> str | None:
    if name not in _AXES[kind]:
        return f"{kind.value} 표에 쓸 수 없는 축: {name!r}"
    if not values:
        return f"축 {name} 값이 없다"
    for value in values:
        if name == "region" and value not in _REGIONS:
            return f"region 값은 {sorted(_REGIONS)}다: {value!r}"
        if name == "occupants" and not _OCCUPANTS.fullmatch(value):
            return f"occupants 값: {value!r}"
        if name == "support_amount" and not _SUPPORT_AMOUNT.fullmatch(value):
            return f"support_amount 값: {value!r}"
    return None


def _is_valid_cell(kind: LookupTableKind, value: Any) -> bool:
    if isinstance(value, bool) or not isinstance(value, int | float):
        return False
    if kind == LookupTableKind.LEASE_INTEREST_RATE:
        return 0 < value <= _MAX_RATE
    if kind == LookupTableKind.SUPPORT_LIMIT:
        return isinstance(value, int) and value >= _MIN_LIMIT
    return isinstance(value, int) and value >= 0


def _find_rounding(stated: str, examples: Sequence[LLMRentExample]) -> str | None:
    """원문이 말한 끝수 처리. 없으면 계산 예시가 모두 맞는 가장 작은 단위."""
    code = stated.strip().upper()
    if code in _ROUNDING_TEXTS:
        return code
    candidates = [code for code, _ in _ROUNDING_UNITS]
    seen = False
    for example in examples:
        amount = _compute_example(example)
        rent = _parse_number(example.monthly_rent)
        if amount is None or rent is None:
            continue
        seen = True
        candidates = [
            code
            for code, unit in _ROUNDING_UNITS
            if code in candidates
            and (amount / unit).to_integral_value(ROUND_FLOOR) * unit == Decimal(str(rent))
        ]
    return candidates[0] if seen and candidates else None


def _compute_example(example: LLMRentExample) -> Decimal | None:
    try:
        principal = Decimal(example.principal.replace(",", "").strip())
        rate = Decimal(example.annual_rate_percent.replace("%", "").strip())
    except InvalidOperation:
        return None
    return principal * rate / 100 / 12


def _parse_number(text: str) -> float | None:
    try:
        return float(text.replace(",", "").strip())
    except ValueError:
        return None


def _load_json(text: str) -> Any:
    try:
        return json.loads(text)
    except json.JSONDecodeError:
        return None


def _fail(result: ConvertedJeonse, key: str, detail: str) -> None:
    result.failures.append(ObjectFailure(key, FailureReason.SCHEMA_INVALID, detail))

"""공고 단위 임대기간(497). 공고당 1개 `LEASE` 묶음에서 뽑아 빈 임대조건 행의 lease_term에 넣는다.

최대 거주기간·갱신 계약은 임대조건 표가 아니라 유의사항 절에 있는 공고가 있다(SH 2차 행복
「O8 최대 거주기간 및 갱신계약」, C-c8036b71-0387). 임대조건 묶음마다 참조를 붙이면 묶음마다 입력이
늘어서, 공고 단위로 한 번 뽑아 채운다. 공급 대상마다 최대 거주기간이 다르면 `max_years`를 비우고
`note`에 대상별로 적는다. 임대조건 묶음이 이미 뽑은 lease_term은 바꾸지 않는다.
"""

from __future__ import annotations

from collections.abc import Sequence
from dataclasses import dataclass, field

from oinkoink_ai.extract.bundles import Bundle
from oinkoink_ai.extract.convert import ConvertedBundle, ObjectFailure, _Converter
from oinkoink_ai.extract.llm_models import LLMLeaseExtraction
from oinkoink_ai.schema.codes import FailureReason
from oinkoink_ai.schema.models import LeaseTerm, RentCondition

LEASE_TARGET = "LEASE"


@dataclass
class ConvertedLease:
    lease_term: LeaseTerm | None = None
    evidence_clause_ids: list[str] = field(default_factory=list)
    failures: list[ObjectFailure] = field(default_factory=list)


@dataclass
class LeaseValues:
    rent_conditions: list[RentCondition]
    marks: list[str] = field(default_factory=list)


def convert_lease_extraction(extraction: LLMLeaseExtraction, bundle: Bundle) -> ConvertedLease:
    """LLM 출력을 LeaseTerm 하나로. 둘 이상이면 실패다(공고 단위 1개)."""
    result = ConvertedLease()
    if not extraction.lease_terms:
        return result
    if len(extraction.lease_terms) > 1:
        result.failures.append(
            ObjectFailure(LEASE_TARGET, FailureReason.SCHEMA_INVALID, "lease_terms가 둘 이상이다")
        )
        return result
    lease = extraction.lease_terms[0]
    numbers: dict[str, int | None] = {}
    for name in ("initial_years", "renewals", "max_years"):
        text = getattr(lease, name).strip()
        if text and not text.isdigit():
            result.failures.append(
                ObjectFailure(LEASE_TARGET, FailureReason.SCHEMA_INVALID, f"{name} {text!r}")
            )
            return result
        numbers[name] = int(text) if text else None
    note = lease.note.strip() or None
    if all(v is None for v in numbers.values()) and note is None:
        return result
    common = _Converter(bundle, ConvertedBundle(failures=result.failures), {}, {})
    result.evidence_clause_ids = common.filter_evidence(LEASE_TARGET, lease.evidence_clause_ids)
    if not result.evidence_clause_ids:
        return result
    result.lease_term = LeaseTerm(**numbers, note=note)
    return result


def set_lease_terms(
    converted: ConvertedLease, rent_conditions: Sequence[RentCondition]
) -> LeaseValues:
    """lease_term이 빈 임대조건 행에 공고 단위 임대기간을 넣고 근거 조항을 더한다."""
    values = LeaseValues(rent_conditions=list(rent_conditions))
    lease = converted.lease_term
    if lease is None:
        return values
    filled = 0
    for n, row in enumerate(values.rent_conditions):
        if row.lease_term is not None:
            continue
        evidence = list(dict.fromkeys([*row.evidence_clause_ids, *converted.evidence_clause_ids]))
        values.rent_conditions[n] = row.model_copy(
            update={"lease_term": lease, "evidence_clause_ids": evidence}
        )
        filled += 1
    values.marks.append(f"P6b 임대기간: 공고 단위 lease_term을 임대조건 {filled}행에 넣음")
    return values

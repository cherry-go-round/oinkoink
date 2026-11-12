"""공고 단위 임대기간(497)과 예비자 유지기간 영구(no_limit). GMS는 부르지 않는다."""

from datetime import date
from types import SimpleNamespace

import pytest
from pydantic import ValidationError

from oinkoink_ai.extract import build_bundles, extract_lease_terms
from oinkoink_ai.extract.bundles import LEASE_BUNDLE_ID, Bundle
from oinkoink_ai.extract.lease import convert_lease_extraction, set_lease_terms
from oinkoink_ai.extract.llm_models import LLMLeaseExtraction, LLMLeaseTerm
from oinkoink_ai.schema.codes import ClauseKind, RentAttachKind, RentStructure, ValueStatus
from oinkoink_ai.schema.models import LeaseTerm, RentCondition, WaitlistValidity

NV = "NV-SH428-1"
TABLE = "C-c8036b71-0387"
NOTE = (
    "계약 2년, 2년 단위 갱신. 최대 거주기간: 대학생·청년 6년(자녀가 있으면 10년), "
    "고령자·주거급여수급자 20년"
)


class _FakeLLM:
    def __init__(self, *outputs):
        self.outputs = list(outputs)
        self.messages = self

    def parse(self, **kwargs):
        return SimpleNamespace(
            parsed_output=self.outputs.pop(0),
            stop_reason="end_turn",
            usage=SimpleNamespace(input_tokens=1000, output_tokens=100),
            _request_id="req_1",
        )


def _bundle() -> Bundle:
    return Bundle(
        bundle_id=LEASE_BUNDLE_ID,
        clause_kind=ClauseKind.DATA,
        kind_basis=LEASE_BUNDLE_ID,
        section_path=["임대기간"],
        page_indexes=[41],
        clause_ids=[TABLE],
        text="## LEASE 임대기간",
        evidence_ids=frozenset({TABLE}),
    )


def _output(**changes) -> LLMLeaseExtraction:
    values = {
        "initial_years": "2",
        "renewals": "",
        "max_years": "",
        "note": NOTE,
        "evidence_clause_ids": [TABLE],
    }
    return LLMLeaseExtraction(lease_terms=[LLMLeaseTerm(**(values | changes))])


def _rent(n: int, lease: LeaseTerm | None = None) -> RentCondition:
    return RentCondition(
        rent_condition_id=f"RC-c8036b71-B08-{n:02d}",
        notice_version_id=NV,
        attach_kind=RentAttachKind.NOTICE,
        applies_if_key="ALL",
        rent_structure=RentStructure.DEPOSIT_MONTHLY,
        deposit=10_000_000,
        monthly_rent=100_000,
        lease_term=lease,
        value_status=ValueStatus.PRESENT,
        amount_basis_date=date(2026, 8, 28),
        evidence_clause_ids=["C-c8036b71-0300"],
        natural_key=f"COMMON|{n}|ALL",
    )


def test_waitlist_validity_no_limit_has_no_period() -> None:
    """SH 행복 「예비입주자 유효기간은 영구」(C-c8036b71-0399)."""
    assert WaitlistValidity.model_validate({"no_limit": True}).no_limit is True
    with pytest.raises(ValidationError):
        WaitlistValidity.model_validate({"no_limit": True, "value": 60})
    with pytest.raises(ValidationError):
        WaitlistValidity.model_validate({"value": 60, "unit": "DAYS"})


def test_lease_bundle_collects_max_residence_clause(make_clause, make_document) -> None:
    """최대 거주기간 표가 임대조건 묶음 밖(유의사항 절)에 있어도 LEASE 묶음에 들어간다."""
    text = (
        "◦ 입주 자격별 최대 거주기간 • 이 주택의 임대차 계약기간은 2년입니다. 2년 단위로 계약을 "
        "갱신할 수 있으며, 최대 거주기간은 아래와 같습니다."
    )
    path = ["신청 자격", "5-3 신청 시 유의사항", "○ 재공급", "O8 최대 거주기간 및 갱신계약"]
    clauses = [
        make_clause("C-aaaaaaaa-0001", "임대보증금 1,000만원 월임대료 10만원", ["4. 임대조건"]),
        make_clause("C-aaaaaaaa-0002", text, path),
    ]
    lease = next(b for b in build_bundles(make_document(clauses)) if b.bundle_id == "LEASE")

    assert lease.clause_ids == ["C-aaaaaaaa-0002"]
    assert lease.skip_reason is None


def test_lease_converts_and_fills_only_empty_rows() -> None:
    converted = convert_lease_extraction(_output(), _bundle())

    assert converted.failures == []
    assert converted.lease_term == LeaseTerm(initial_years=2, note=NOTE)
    own = LeaseTerm(initial_years=2, renewals=1, max_years=4)
    values = set_lease_terms(converted, [_rent(1), _rent(2, own)])

    assert values.rent_conditions[0].lease_term == converted.lease_term
    assert values.rent_conditions[0].evidence_clause_ids == ["C-c8036b71-0300", TABLE]
    assert values.rent_conditions[1].lease_term == own  # 임대조건 묶음이 뽑은 값은 그대로
    assert values.marks == ["P6b 임대기간: 공고 단위 lease_term을 임대조건 1행에 넣음"]


def test_lease_rejects_non_numbers_and_unknown_evidence() -> None:
    assert convert_lease_extraction(_output(initial_years="2년"), _bundle()).lease_term is None
    missing = convert_lease_extraction(_output(evidence_clause_ids=["C-x-9999"]), _bundle())
    assert missing.lease_term is None
    assert missing.failures


def test_extract_lease_terms_keeps_result_without_failures() -> None:
    result = extract_lease_terms(_bundle(), llm=_FakeLLM(_output()), model="claude-sonnet-5-5")

    assert result.lease is not None
    assert result.lease.lease_term == LeaseTerm(initial_years=2, note=NOTE)
    assert result.est_credits > 0

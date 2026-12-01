"""노출 조건이 거짓인 본인 칸을 해당 없음으로 읽기(S15P31A303-862)."""

from oinkoink_ai.judgment import DetailRequest
from oinkoink_ai.judgment.gated import apply_gated_fields


def _request(facts: dict, unknown=(), not_applicable=()) -> DetailRequest:
    return DetailRequest.model_validate(
        {
            "request_id": "862",
            "judge_date": "2026-11-25",
            "notice_version_id": "NV-T-1",
            "person": {
                "profile_version": 1,
                "facts": facts,
                "unknown_fields": list(unknown),
                "not_applicable_fields": list(not_applicable),
                "members": [],
                "history": {"state": "NONE"},
            },
        }
    )


def _closed(request: DetailRequest) -> set[str]:
    return set(apply_gated_fields(request).person.not_applicable_fields)


def test_spouse_disability_type_closed_without_disabled_spouse() -> None:
    """충주 LPR-31~34: 등록 장애인 관계에 배우자가 없으면 배우자 장애 유형은 묻지 않는다."""
    facts = {"registered_disabled_relations": [], "is_married_or_engaged": False}
    assert "spouse_disability_type" in _closed(_request(facts))


def test_spouse_disability_type_stays_open_for_disabled_spouse() -> None:
    closed = _closed(_request({"registered_disabled_relations": ["SPOUSE"]}))
    assert "spouse_disability_type" not in closed


def test_unknown_or_missing_gate_keeps_field_open() -> None:
    """조건 칸이 모름이거나 값이 없으면 계산하지 않고 지금처럼 묻는다."""
    unknown = _request({}, unknown=["registered_disabled_relations"])
    assert "spouse_disability_type" not in _closed(unknown)
    assert "spouse_disability_type" not in _closed(_request({}))


def test_answered_field_is_not_closed() -> None:
    request = _request({"registered_disabled_relations": [], "spouse_disability_type": "MENTAL"})
    assert "spouse_disability_type" not in _closed(request)


def test_closed_gate_closes_its_follow_ups() -> None:
    """미혼이면 배우자 소득 유무가 해당 없음이고, 그 뒤 칸인 배우자 월소득도 해당 없음이다."""
    closed = _closed(_request({"is_married_or_engaged": False}))
    assert {"spouse_has_income", "spouse_monthly_income"} <= closed


def test_married_person_keeps_spouse_fields_open() -> None:
    closed = _closed(_request({"is_married_or_engaged": True}))
    assert "spouse_has_income" not in closed and "spouse_monthly_income" not in closed


def test_existing_not_applicable_is_kept() -> None:
    request = _request({"registered_disabled_relations": ["SPOUSE"]}, not_applicable=["is_engaged"])
    closed = _closed(request)
    assert "is_engaged" in closed and "spouse_disability_type" not in closed


def test_request_unchanged_when_no_gate_can_be_computed() -> None:
    request = _request({"birth_date": "1990-01-01"})
    assert apply_gated_fields(request) is request

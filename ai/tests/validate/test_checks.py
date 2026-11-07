"""재추출 대상 검사(③ 숫자·날짜, ⑦ 빠뜨림, ⑧ 계층 섞임)와 재추출 연결."""

import json

from oinkoink_ai.extract import build_bundles
from oinkoink_ai.extract.convert import convert_extraction
from oinkoink_ai.extract.llm_models import (
    LLMHouseholdMember,
    LLMHouseholdScope,
    LLMLookupAxis,
    LLMLookupCell,
    LLMLookupTable,
)
from oinkoink_ai.schema.codes import FailureReason, ValidationStatus
from oinkoink_ai.validate import create_bundle_validator
from oinkoink_ai.validate.checks import HOUSEHOLD_ONLY, NOT_COVERED, OUT_OF_SCOPE

NV = "NV-TEST-1"


def _check(case, output):
    bundle, documents = case
    converted = convert_extraction(output, bundle, notice_version_id=NV)
    return create_bundle_validator(documents)(converted, bundle)


def _asset_rule(make_rule, value, **changes):
    condition = {"cmp": "<=", "left": {"user": "applicant_total_assets"}, "right": {"const": value}}
    return make_rule(key="R2", topic_code="ASSET", condition_json=json.dumps(condition), **changes)


def _birth_rule(make_rule, value):
    condition = {"cmp": ">=", "left": {"user": "birth_date"}, "right": {"const": value}}
    return make_rule(key="R3", topic_code="AGE", condition_json=json.dumps(condition))


def test_number_in_source_passes(condition_case, make_rule, make_output) -> None:
    output = make_output(make_rule(), _asset_rule(make_rule, 345000000))

    assert _check(condition_case, output) == []


def test_number_not_in_source_is_no_evidence(condition_case, make_rule, make_output) -> None:
    output = make_output(make_rule(), _asset_rule(make_rule, 34500000))
    failures = _check(condition_case, output)

    assert [(f.target_key, f.reason) for f in failures] == [("R2", FailureReason.NO_EVIDENCE)]
    assert "34,500,000" in failures[0].detail


def test_date_checks(condition_case, make_rule, make_output) -> None:
    present = _check(condition_case, make_output(make_rule(), _birth_rule(make_rule, "1986-10-03")))
    missing = _check(condition_case, make_output(make_rule(), _birth_rule(make_rule, "1986-10-04")))
    wrong = _check(condition_case, make_output(make_rule(), _birth_rule(make_rule, "1986.10.03")))

    assert present == []
    assert [f.reason for f in missing] == [FailureReason.NO_EVIDENCE]
    assert [f.reason for f in wrong] == [FailureReason.SCHEMA_INVALID]


def test_lookup_cell_not_in_table_is_no_evidence(
    make_clause, make_document, make_rule, make_output
):
    path = ["■ 입주자격"]
    clauses = [
        make_clause("C-aaaaaaaa-0001", "■ 입주자격", path),
        make_clause("C-aaaaaaaa-0002", "소득 기준표에 따른다. " + "가" * 300, path),
        make_clause("C-aaaaaaaa-0003", "| 가구원수 | 소득 |", path),
        make_clause(
            "C-aaaaaaaa-0003-r001",
            "가구원수: 1인 | 소득: 4,576,036원",
            path,
            parent_clause_id="C-aaaaaaaa-0003",
        ),
    ]
    document = make_document(clauses)
    case = (build_bundles(document)[0], [document])
    table = LLMLookupTable(
        key="LT1",
        table_kind="INCOME_THRESHOLD",
        variant_code="",
        apply_track_label="",
        source_clause_id="C-aaaaaaaa-0003",
        axes=[LLMLookupAxis(name="household_size", values=["1"])],
        cells=[LLMLookupCell(key=["1"], value=4576000.0)],
        unit="KRW/month",
        origin="IN_NOTICE",
        source_label="소득 기준표",
        evidence_clause_ids=[],
    )
    failures = _check(case, make_output(make_rule(), lookup_tables=[table]))

    assert [(f.target_key, f.reason) for f in failures] == [("LT1", FailureReason.NO_EVIDENCE)]


def test_uncovered_clause_is_reported_unless_unextracted(
    make_clause, make_document, make_rule, make_output
) -> None:
    path = ["■ 입주자격"]
    clauses = [
        make_clause("C-aaaaaaaa-0001", "■ 입주자격", path),
        make_clause("C-aaaaaaaa-0002", "공고일 현재 무주택자. " + "가" * 300, path),
        make_clause("C-aaaaaaaa-0003", "외국인은 신청할 수 없습니다. 국적을 확인합니다.", path),
        make_clause("C-aaaaaaaa-0004", "짧은 줄", path),
    ]
    document = make_document(clauses)
    case = (build_bundles(document)[0], [document])

    missing = _check(case, make_output(make_rule()))
    noted = _check(
        case, make_output(make_rule(), unextracted=["[C-aaaaaaaa-0003] 외국인 제한 — 컬럼 없음"])
    )

    assert [(f.target_key, f.reason) for f in missing] == [("C-aaaaaaaa-0003", NOT_COVERED)]
    assert noted == []


def test_other_tier_rule_is_out_of_scope(make_clause, make_document, make_rule, make_output):
    path = ["■ 신혼부부 입주자격"]
    clauses = [
        make_clause("C-aaaaaaaa-0001", "■ 신혼부부 입주자격", path),
        make_clause("C-aaaaaaaa-0002", "공고일 현재 무주택자. " + "가" * 300, path),
    ]
    document = make_document(clauses)
    case = (build_bundles(document)[0], [document])
    output = make_output(
        make_rule(apply_track_label="신혼부부"),
        make_rule(key="R2", topic_code="X", apply_track_label="대학생 우선공급"),
    )

    failures = _check(case, output)

    assert [(f.target_key, f.reason) for f in failures] == [("R2", OUT_OF_SCOPE)]


def test_number_failure_is_retried_once_with_reason(
    condition_case, make_rule, make_output, run_validation
) -> None:
    wrong = make_output(make_rule(), _asset_rule(make_rule, 34500000))
    fixed = make_output(make_rule(), _asset_rule(make_rule, 345000000))

    report, llm = run_validation(condition_case, wrong, fixed)

    assert len(llm.contents) == 2
    assert "R2 NO_EVIDENCE" in llm.contents[1]
    assert report.is_retried
    assert all(r.validation_status == ValidationStatus.PASSED for r in report.rules)


def _scope_output(make_rule, make_output, *relations):
    scope = LLMHouseholdScope(
        key="HS1",
        apply_track_label="",
        item="HOUSING",
        applies_when_json="",
        members=[LLMHouseholdMember(relation=r, condition_json="") for r in relations],
        exceptions=[],
        source_label="무주택세대구성원",
        evidence_clause_ids=["C-aaaaaaaa-0002"],
    )
    output = make_output(make_rule(household_scope_key="HS1"))
    output.household_scopes = [scope]
    return output


def test_household_member_only_scope_asks_retry(condition_case, make_rule, make_output) -> None:
    failures = _check(condition_case, _scope_output(make_rule, make_output, "HOUSEHOLD_MEMBER"))

    assert [(f.target_key, f.reason) for f in failures] == [("HS1", HOUSEHOLD_ONLY)]
    assert not failures[0].is_code  # 재추출 지시에만 쓰고 객체에 남기지 않는다


def test_scope_with_named_relation_passes(condition_case, make_rule, make_output) -> None:
    with_self = _scope_output(make_rule, make_output, "SELF", "HOUSEHOLD_MEMBER")
    with_spouse = _scope_output(make_rule, make_output, "SPOUSE", "HOUSEHOLD_MEMBER")

    assert _check(condition_case, with_self) == []
    assert _check(condition_case, with_spouse) == []


def _unit_table_case(make_clause, make_document, note: str):
    path = ["■ 입주자격"]
    clauses = [
        make_clause("C-aaaaaaaa-0001", "■ 입주자격", path),
        make_clause("C-aaaaaaaa-0002", "자산은 아래 표에 따른다. " + "가" * 300, path),
        make_clause("C-aaaaaaaa-0003", note, path),
        make_clause("C-aaaaaaaa-0004", "| 자녀 | 총자산 |\n| --- | --- |\n| 0명 | 34,500 |", path),
    ]
    document = make_document(clauses)
    return build_bundles(document)[0], [document]


def _asset_table_output(make_rule, make_output, value: int):
    table = LLMLookupTable(
        key="LT1",
        table_kind="ASSET_THRESHOLD",
        variant_code="",
        apply_track_label="",
        source_clause_id="C-aaaaaaaa-0004",
        axes=[LLMLookupAxis(name="children", values=["0"])],
        cells=[LLMLookupCell(key=["0"], value=value)],
        unit="KRW",
        origin="IN_NOTICE",
        source_label="자산기준",
        evidence_clause_ids=["C-aaaaaaaa-0004"],
    )
    return make_output(
        make_rule(evidence_clause_ids=["C-aaaaaaaa-0002", "C-aaaaaaaa-0003", "C-aaaaaaaa-0004"]),
        lookup_tables=[table],
    )


def test_unit_note_before_table_converts_cells(make_clause, make_document, make_rule, make_output):
    case = _unit_table_case(make_clause, make_document, "(단위 : 만원)")

    assert _check(case, _asset_table_output(make_rule, make_output, 345000000)) == []


def test_wrong_cell_stays_no_evidence_with_unit_note(
    make_clause, make_document, make_rule, make_output
):
    case = _unit_table_case(make_clause, make_document, "(단위 : 만원)")
    failures = _check(case, _asset_table_output(make_rule, make_output, 346000000))

    assert [(f.target_key, f.reason) for f in failures] == [("LT1", FailureReason.NO_EVIDENCE)]


def test_table_without_unit_note_is_not_converted(
    make_clause, make_document, make_rule, make_output
):
    case = _unit_table_case(make_clause, make_document, "아래 표를 본다")
    failures = _check(case, _asset_table_output(make_rule, make_output, 345000000))

    assert [(f.target_key, f.reason) for f in failures] == [("LT1", FailureReason.NO_EVIDENCE)]


def _period_rule(make_rule, condition):
    return make_rule(key="R4", topic_code="OTHER_PERIOD", condition_json=json.dumps(condition))


def _diff(field, unit="years"):
    return {"date_diff": {"from": {"user": field}, "to": {"notice": "notice_date"}, "unit": unit}}


def _period_failures(case, make_rule, make_output, condition):
    failures = _check(case, make_output(make_rule(), _period_rule(make_rule, condition)))
    return [(f.target_key, f.reason) for f in failures if "N년·N개월 이내" in f.detail]


def test_inclusive_period_asks_retry(condition_case, make_rule, make_output) -> None:
    """기간 「N년 이내」를 <=·between으로 쓰면 재추출한다(-308). 만 N년인 날도 통과하기 때문이다."""
    inclusive = [
        {"cmp": "<=", "left": _diff("graduation_date"), "right": {"const": 2}},
        {"cmp": ">=", "left": {"const": 2}, "right": _diff("marriage_date")},
        {"between": _diff("marriage_date", "months"), "min": {"const": 0}, "max": {"const": 3}},
        {"any": [{"all": [{"cmp": "<=", "left": _diff("marriage_date"), "right": {"const": 2}}]}]},
    ]
    for condition in inclusive:
        assert _period_failures(condition_case, make_rule, make_output, condition) == [
            ("R4", FailureReason.SCHEMA_INVALID)
        ], condition


def test_strict_period_age_and_days_pass(condition_case, make_rule, make_output) -> None:
    """< N 기간, 생년월일에서 잰 나이(「만 39세 이하」), 「N년 이상」, 일 단위는 걸리지 않는다."""
    passing = [
        {"cmp": "<", "left": _diff("graduation_date"), "right": {"const": 2}},
        {"cmp": "<=", "left": _diff("birth_date"), "right": {"const": 3}},
        {"cmp": ">=", "left": _diff("marriage_date"), "right": {"const": 2}},
        {"cmp": "<=", "left": _diff("marriage_date", "days"), "right": {"const": 3}},
    ]
    for condition in passing:
        assert _period_failures(condition_case, make_rule, make_output, condition) == [], condition


def test_disqualification_column_mixed_with_other_column_is_retried(
    condition_case, make_rule, make_output, run_validation
) -> None:
    """결격 칸은 판정에서 빠지므로 다른 칸과 한 규칙에 두지 않는다(-392·-415)."""
    mixed = {
        "all": [
            {
                "cmp": "==",
                "left": {"user": "has_illegal_sublease_record"},
                "right": {"const": True},
            },
            {"cmp": "==", "left": {"user": "owns_house"}, "right": {"const": True}},
        ]
    }
    output = make_output(make_rule(condition_json=json.dumps(mixed)))

    report, llm = run_validation(condition_case, output, output)

    assert len(llm.contents) == 2 and "결격 칸" in llm.contents[1]
    assert report.rules[0].validation_status == ValidationStatus.UNRESOLVED


def test_disqualification_column_alone_passes(
    condition_case, make_rule, make_output, run_validation
) -> None:
    alone = {"cmp": "==", "left": {"user": "has_illegal_sublease_record"}, "right": {"const": True}}
    output = make_output(make_rule(condition_json=json.dumps(alone), effect_kind="CANNOT_APPLY"))

    report, llm = run_validation(condition_case, output)

    assert len(llm.contents) == 1
    assert report.rules[0].validation_status == ValidationStatus.PASSED


def _sigungu_failures(case, make_rule, make_output, condition):
    rule = make_rule(key="R5", topic_code="RESIDENCE", condition_json=json.dumps(condition))
    failures = _check(case, make_output(make_rule(), rule))
    return [(f.target_key, f.reason) for f in failures if "시·군·구 칸" in f.detail]


def test_sigungu_column_with_sido_value_asks_retry(condition_case, make_rule, make_output) -> None:
    """시·군·구 칸에 시·도 이름만 넣으면 재추출한다(501 정선 B16 「강원특별자치도」)."""
    wrong = [
        {
            "cmp": "==",
            "left": {"user": "spouse_residence_sigungu"},
            "right": {"const": "강원특별자치도"},
        },
        {"in": {"user": "residence_sigungu"}, "set": ["강원특별자치도 정선군", "서울특별시"]},
    ]
    for condition in wrong:
        assert _sigungu_failures(condition_case, make_rule, make_output, condition) == [
            ("R5", FailureReason.SCHEMA_INVALID)
        ], condition


def test_sigungu_with_sido_prefix_and_sido_column_pass(
    condition_case, make_rule, make_output
) -> None:
    passing = [
        {"in": {"user": "spouse_residence_sigungu"}, "set": ["강원특별자치도 정선군"]},
        {"in": {"user": "spouse_residence_sido"}, "set": ["강원특별자치도"]},
        {"cmp": "==", "left": {"user": "residence_sido"}, "right": {"const": "강원특별자치도"}},
    ]
    for condition in passing:
        assert _sigungu_failures(condition_case, make_rule, make_output, condition) == [], condition

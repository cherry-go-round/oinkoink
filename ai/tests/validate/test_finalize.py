"""재추출 뒤 처리: 격리, 값참조표 실패 옮기기, ④⑥⑧⑨⑩, 빠뜨림·출력 없음 → UNSUPPORTED 규칙."""

import json

import pytest

from oinkoink_ai.extract import build_bundles
from oinkoink_ai.extract.llm_models import LLMLookupAxis, LLMLookupCell, LLMLookupTable
from oinkoink_ai.parse.document import ClauseExtra
from oinkoink_ai.schema.codes import (
    Certainty,
    FailureReason,
    JudgmentMethod,
    ValidationStatus,
)
from oinkoink_ai.validate.finalize import ALWAYS_TRUE

PATH = ["■ 입주자격"]


def _cmp(column: str, op: str, value) -> str:
    return json.dumps({"cmp": op, "left": {"user": column}, "right": {"const": value}})


def _by_key(report) -> dict[str, object]:
    return {r.natural_key.split("|")[-1]: r for r in report.rules}


@pytest.fixture
def table_case(make_clause, make_document):
    """본문 + 표 1개(3행). 2행 금액 칸에 숫자 두 개가 뭉쳐 있다."""
    clauses = [
        make_clause("C-aaaaaaaa-0001", "■ 입주자격", PATH),
        make_clause("C-aaaaaaaa-0002", "공고일 현재 무주택자. 소득은 아래 표. " + "가" * 300, PATH),
        make_clause("C-aaaaaaaa-0003", "| 가구원수 | 소득 |", PATH),
    ]
    cells = [["1인", "4,576,036"], ["2인", "6,452,897 6,500,000"], ["3인", "8,168,429"]]
    extras = {}
    for n, row in enumerate(cells, 1):
        row_id = f"C-aaaaaaaa-0003-r{n:03d}"
        text = f"가구원수: {row[0]} | 소득: {row[1]}원"
        clauses.append(make_clause(row_id, text, PATH, parent_clause_id="C-aaaaaaaa-0003"))
        extras[row_id] = ClauseExtra(row_cells=row)
    document = make_document(clauses, extras=extras)
    return build_bundles(document)[0], [document]


def _income_table(value: float) -> LLMLookupTable:
    return LLMLookupTable(
        key="LT1",
        table_kind="INCOME_THRESHOLD",
        variant_code="",
        apply_track_label="",
        source_clause_id="C-aaaaaaaa-0003",
        axes=[LLMLookupAxis(name="household_size", values=["1"])],
        cells=[LLMLookupCell(key=["1"], value=value)],
        unit="KRW/month",
        origin="IN_NOTICE",
        source_label="소득 기준표",
        evidence_clause_ids=[],
    )


def _income_rule(make_rule, **changes):
    condition = {
        "cmp": "<=",
        "left": {"user": "applicant_monthly_income"},
        "right": {"lookup": "LT1", "key": {"household_size": {"const": 1}}},
    }
    values = {
        "key": "R2",
        "topic_code": "INCOME",
        "condition_json": json.dumps(condition),
        "evidence_clause_ids": ["C-aaaaaaaa-0003-r001"],
    }
    return make_rule(**(values | changes))


def test_only_failed_rule_is_isolated(condition_case, make_rule, make_output, run_validation):
    wrong = make_rule(
        key="R2", topic_code="ASSET", condition_json=_cmp("applicant_total_assets", "<=", 1)
    )
    wrong = wrong.model_copy(
        update={"condition_json": _cmp("applicant_total_assets", "<=", 34500000)}
    )
    output = make_output(make_rule(), wrong)

    report, llm = run_validation(condition_case, output, output)
    rules = _by_key(report)

    assert len(llm.contents) == 2  # 재추출 1회까지만
    assert rules["HOUSING"].validation_status == ValidationStatus.PASSED
    assert rules["ASSET"].validation_status == ValidationStatus.UNRESOLVED
    assert rules["ASSET"].failure_reasons == [FailureReason.NO_EVIDENCE]
    assert report.reason_counts == {"NO_EVIDENCE": 1}


def test_lookup_table_failure_moves_to_rules_that_use_it(
    table_case, make_rule, make_output, run_validation
):
    output = make_output(
        make_rule(), _income_rule(make_rule), lookup_tables=[_income_table(4576000.0)]
    )

    report, _ = run_validation(table_case, output, output)
    rules = _by_key(report)

    assert rules["INCOME"].validation_status == ValidationStatus.UNRESOLVED
    assert rules["INCOME"].failure_reasons == [FailureReason.NO_EVIDENCE]
    assert rules["HOUSING"].validation_status == ValidationStatus.PASSED


def test_rule_on_merged_cell_needs_review(table_case, make_rule, make_output, run_validation):
    merged = make_rule(
        key="R2",
        topic_code="INCOME2",
        condition_json=_cmp("applicant_monthly_income", "<=", 6452897),
        evidence_clause_ids=["C-aaaaaaaa-0003-r002"],
    )
    clean = _income_rule(make_rule, key="R3")
    output = make_output(make_rule(), merged, clean, lookup_tables=[_income_table(4576036.0)])

    report, llm = run_validation(table_case, output)
    rules = _by_key(report)

    assert len(llm.contents) == 1
    assert rules["INCOME2"].certainty == Certainty.NEEDS_REVIEW
    assert rules["INCOME2"].validation_status == ValidationStatus.PASSED
    # 뭉친 행이 있는 표에서 나온 값참조표를 쓰는 규칙도 표시한다
    assert rules["INCOME"].certainty == Certainty.NEEDS_REVIEW
    assert rules["HOUSING"].certainty == Certainty.CONFIRMED
    assert any(mark.startswith("⑨") for mark in report.marks)


def test_other_tier_rule_is_dropped(
    make_clause, make_document, make_rule, make_output, run_validation
):
    path = ["■ 신혼부부 입주자격"]
    clauses = [
        make_clause("C-aaaaaaaa-0001", path[0], path),
        make_clause("C-aaaaaaaa-0002", "공고일 현재 무주택자. " + "가" * 300, path),
    ]
    document = make_document(clauses)
    case = (build_bundles(document)[0], [document])
    output = make_output(
        make_rule(apply_track_label="신혼부부"),
        make_rule(key="R2", topic_code="STUDENT", apply_track_label="대학생"),
    )

    report, _ = run_validation(case, output, output)

    assert [r.natural_key.split("|")[-1] for r in report.rules] == ["HOUSING"]
    assert len(report.dropped_rule_ids) == 1


_PLACEHOLDER = json.dumps(
    {
        "all": [
            {"cmp": "==", "left": {"user": "owns_house"}, "right": {"const": False}},
            {"cmp": "==", "left": {"user": "NO_COLUMN|시설장 추천"}, "right": {"const": True}},
        ]
    }
)


def test_unsupported_method_is_unresolved(condition_case, make_rule, make_output, run_validation):
    output = make_output(make_rule(method="UNSUPPORTED", condition_json=_PLACEHOLDER))

    report, _ = run_validation(condition_case, output)
    (rule,) = report.rules

    assert rule.validation_status == ValidationStatus.UNRESOLVED
    assert rule.failure_reasons == [FailureReason.UNSUPPORTED]


def test_unsupported_without_placeholder_is_retried(
    condition_case, make_rule, make_output, run_validation
):
    """-500: 미등록 규칙이 아는 칸만 쓰고 칸 없는 요건을 빼면 자리표시를 받으려 다시 부른다."""
    first = make_output(
        make_rule(method="UNSUPPORTED", condition_json=_cmp("owns_house", "==", False))
    )
    retried = make_output(make_rule(method="UNSUPPORTED", condition_json=_PLACEHOLDER))

    report, llm = run_validation(condition_case, first, retried)
    (rule,) = report.rules

    assert len(llm.contents) == 2
    assert "NO_COLUMN|<원문 요건 짧게>" in llm.contents[1]
    assert "NO_COLUMN|시설장 추천" in json.dumps(
        rule.model_dump(mode="json", by_alias=True), ensure_ascii=False
    )
    assert rule.failure_reasons == [FailureReason.UNSUPPORTED]


def test_same_natural_key_same_meaning_is_merged(
    condition_case, make_rule, make_output, run_validation
):
    twin = make_rule(key="R2", evidence_clause_ids=["C-aaaaaaaa-0001"])
    report, _ = run_validation(condition_case, make_output(make_rule(), twin))
    (rule,) = report.rules

    assert rule.evidence_clause_ids == ["C-aaaaaaaa-0002", "C-aaaaaaaa-0001"]
    assert len(report.dropped_rule_ids) == 1


def test_same_natural_key_different_meaning_is_conflict(
    condition_case, make_rule, make_output, run_validation
):
    other = make_rule(key="R2", condition_json=_cmp("owns_house", "==", True))
    report, _ = run_validation(condition_case, make_output(make_rule(), other))

    assert len(report.rules) == 2
    assert {r.conflict_group for r in report.rules} == {"CG-B01-01"}
    assert all(r.certainty == Certainty.NEEDS_REVIEW for r in report.rules)
    assert all(r.validation_status == ValidationStatus.PASSED for r in report.rules)


def test_shrink_after_retry_needs_review(condition_case, make_rule, make_output, run_validation):
    many = [make_rule(key=f"R{n}", topic_code=f"T{n}") for n in range(1, 5)]
    many[3] = many[3].model_copy(
        update={"condition_json": _cmp("applicant_total_assets", "<=", 999)}
    )
    report, _ = run_validation(condition_case, make_output(*many), make_output(make_rule()))
    (rule,) = report.rules

    assert rule.certainty == Certainty.NEEDS_REVIEW
    assert any(mark.startswith("⑩") for mark in report.marks)


def test_uncovered_clause_becomes_unsupported_rule(
    make_clause, make_document, make_rule, make_output, run_validation
):
    clauses = [
        make_clause("C-aaaaaaaa-0001", "■ 입주자격", PATH),
        make_clause("C-aaaaaaaa-0002", "공고일 현재 무주택자. " + "가" * 300, PATH),
        make_clause("C-aaaaaaaa-0003", "외국인은 신청할 수 없습니다. 국적을 확인합니다.", PATH),
    ]
    document = make_document(clauses)
    case = (build_bundles(document)[0], [document])
    output = make_output(make_rule())

    report, llm = run_validation(case, output, output)
    added = [r for r in report.rules if r.rule_id in report.added_rule_ids]

    assert len(llm.contents) == 2
    assert [r.evidence_clause_ids for r in added] == [["C-aaaaaaaa-0003"]]
    (rule,) = added
    assert rule.method == JudgmentMethod.UNSUPPORTED
    assert rule.topic_code == "OTHER_UNSUPPORTED"
    assert rule.condition.model_dump(mode="json", by_alias=True, exclude_none=True) == ALWAYS_TRUE
    assert rule.failure_reasons == [FailureReason.UNSUPPORTED]
    assert rule.certainty == Certainty.NEEDS_REVIEW


def test_missing_output_becomes_unsupported_rules(condition_case, run_validation) -> None:
    report, llm = run_validation(condition_case, None, None)

    assert len(llm.contents) == 2
    assert [r.evidence_clause_ids for r in report.rules] == [["C-aaaaaaaa-0002"]]
    assert report.rules[0].failure_reasons == [FailureReason.UNSUPPORTED]


def test_unknown_column_ends_as_unsupported(
    condition_case, make_rule, make_output, run_validation
) -> None:
    output = make_output(make_rule(condition_json=_cmp("is_youth", "==", True)))

    report, llm = run_validation(condition_case, output, output)
    (rule,) = report.rules

    assert len(llm.contents) == 2  # 표현할 칸을 고르게 재추출은 한다
    assert "UNKNOWN_COLUMN" in llm.contents[1]
    assert rule.method == JudgmentMethod.UNSUPPORTED
    assert rule.validation_status == ValidationStatus.UNRESOLVED
    assert rule.certainty == Certainty.NEEDS_REVIEW

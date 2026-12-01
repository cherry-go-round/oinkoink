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
from oinkoink_ai.validate.checks import (
    HOUSEHOLD_ONLY,
    NOT_COVERED,
    OUT_OF_SCOPE,
    _is_member_branch_with_size,
)

NV = "NV-TEST-1"


def _check(case, output):
    bundle, documents = case
    converted = convert_extraction(output, bundle, notice_version_id=NV)
    return create_bundle_validator(documents)(converted, bundle)


def _asset_rule(make_rule, value, **changes):
    condition = {"cmp": "<=", "left": {"user": "applicant_total_assets"}, "right": {"const": value}}
    return make_rule(key="R2", topic_code="ASSET", condition_json=json.dumps(condition), **changes)


def _birth_rule(make_rule, value):
    # 날짜 근거 대조용. 신청자 birth_date 날짜 비교는 524 검사에 걸리므로 혼인일로 쓴다
    condition = {"cmp": ">=", "left": {"user": "marriage_date"}, "right": {"const": value}}
    return make_rule(key="R3", topic_code="MARITAL", condition_json=json.dumps(condition))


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


def _percent_table_case(make_clause, make_document, year_text):
    path = ["■ 소득 및 자산보유 기준"]
    clauses = [
        make_clause("C-aaaaaaaa-0001", "■ 소득 및 자산보유 기준", path),
        make_clause(
            "C-aaaaaaaa-0002", f"{year_text} 기준. 출산자녀 1인 10% 가산. " + "가" * 300, path
        ),
        make_clause("C-aaaaaaaa-0003", f"| 가구원수 | {year_text} 70% |", path),
        make_clause(
            "C-aaaaaaaa-0003-r001",
            "가구원수: 3인 | 70%: 5,717,900원",
            path,
            parent_clause_id="C-aaaaaaaa-0003",
        ),
    ]
    document = make_document(clauses)
    return build_bundles(document)[0], [document]


def _percent_table_output(make_rule, make_output, percent):
    """648-v1: 공고에 없는 3인 80% 금액은 비율로 내고 변환이 참조 금액으로 채운다."""
    table = LLMLookupTable(
        key="LT1",
        table_kind="INCOME_THRESHOLD",
        variant_code="",
        apply_track_label="",
        source_clause_id="C-aaaaaaaa-0003",
        axes=[LLMLookupAxis(name="household_size", values=["3"])],
        cells=[LLMLookupCell(key=["3"], value=percent)],
        unit="percent",
        origin="EXTERNAL",
        source_label="소득 기준표",
        evidence_clause_ids=[],
    )
    return make_output(make_rule(), lookup_tables=[table])


def test_reference_amounts_count_as_evidence_for_external_table(
    make_clause, make_document, make_rule, make_output
):
    case = _percent_table_case(make_clause, make_document, "2025년 도시근로자 월평균 소득")

    assert _check(case, _percent_table_output(make_rule, make_output, 80.0)) == []


def test_external_table_without_data_year_is_checked_against_notice(
    make_clause, make_document, make_rule, make_output
):
    case = _percent_table_case(make_clause, make_document, "도시근로자 월평균 소득")
    failures = _check(case, _percent_table_output(make_rule, make_output, 80.0))

    # 연도를 못 찾으면 변환이 채우지 않고(EXTERNAL_DEPENDENCY), 비율 칸은 근거 숫자로도 걸린다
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


def _household_house_failures(case, make_rule, make_output, condition, **labels):
    rule = make_rule(key="R7", condition_json=json.dumps(condition), **labels)
    failures = _check(case, make_output(make_rule(), rule))
    return [(f.target_key, f.reason) for f in failures if "무주택세대구성원" in f.detail]


SELF_HOUSE = {"cmp": "==", "left": {"user": "owns_house"}, "right": {"const": False}}


def test_household_house_label_with_self_column_asks_retry(
    condition_case, make_rule, make_output
) -> None:
    """주어·출처가 무주택세대구성원인데 본인 칸만 보면 재추출한다(871, 21077 B01-01)."""
    cases = [
        {
            "subject_label": "무주택세대구성원",
            "source_label": "입주자격: 공고일 기준 무주택세대구성원만 신청 가능",
        },
        {"subject_label": "신청자", "source_label": "세대구성원 전원 무주택"},
    ]
    for labels in cases:
        assert _household_house_failures(
            condition_case, make_rule, make_output, SELF_HOUSE, **labels
        ) == [("R7", FailureReason.SCHEMA_INVALID)], labels


def test_household_house_with_scope_or_self_label_passes(
    condition_case, make_rule, make_output
) -> None:
    """세대범위를 보거나, 주어에 본인이 있거나(「청년은 신청자 본인만 검증」), 무주택자면 통과."""
    scoped = {
        "all": [
            SELF_HOUSE,
            {
                "quantify": "all",
                "scope": "HS1",
                "where": {"cmp": "==", "left": {"member": "owns_house"}, "right": {"const": False}},
            },
        ]
    }
    cases = [
        (scoped, {"subject_label": "무주택세대구성원", "source_label": "입주자격"}),
        (
            SELF_HOUSE,
            {
                "subject_label": "무주택(청년은 신청자 본인만 검증)",
                "source_label": "무주택세대구성원",
            },
        ),
        (
            SELF_HOUSE,
            {"subject_label": "무주택자", "source_label": "입주자모집공고일 현재 무주택자"},
        ),
    ]
    for condition, labels in cases:
        assert (
            _household_house_failures(condition_case, make_rule, make_output, condition, **labels)
            == []
        ), labels


def _birth_failures(case, make_rule, make_output, condition):
    rule = make_rule(key="R6", topic_code="AGE", condition_json=json.dumps(condition))
    failures = _check(case, make_output(make_rule(), rule))
    return [(f.target_key, f.reason) for f in failures if "date_diff(birth_date" in f.detail]


def test_applicant_birth_date_compared_with_date_asks_retry(
    condition_case, make_rule, make_output
) -> None:
    """신청자 생년월일을 날짜와 직접 비교하면 재추출한다(524 김제 B01 방향 뒤집힘)."""
    wrong = [
        {"cmp": "<=", "left": {"const": "1966-09-07"}, "right": {"user": "birth_date"}},
    ]
    for condition in wrong:
        assert _birth_failures(condition_case, make_rule, make_output, condition) == [
            ("R6", FailureReason.SCHEMA_INVALID)
        ], condition


def test_age_and_member_birth_date_pass(condition_case, make_rule, make_output) -> None:
    age = {
        "date_diff": {
            "from": {"user": "birth_date"},
            "to": {"notice": "notice_date"},
            "unit": "years",
        }
    }
    passing = [
        {"cmp": ">=", "left": age, "right": {"const": 60, "unit": "years"}},
        # 출생일 범위는 양 끝이 원문 그대로라 방향을 틀릴 수 없다(제주 B04)
        {
            "between": {"user": "birth_date"},
            "min": {"const": "1986-11-05"},
            "max": {"const": "2007-11-04"},
        },
        # 출생자녀 「2023.3.28 이후 출생」은 세대원 날짜 비교가 맞다
        {
            "quantify": "any",
            "scope": "HS-x",
            "where": {
                "cmp": ">=",
                "left": {"member": "birth_date"},
                "right": {"const": "2023-03-28"},
            },
        },
    ]
    for condition in passing:
        assert _birth_failures(condition_case, make_rule, make_output, condition) == [], condition


def _member_branch(size_key):
    return {
        "all": [
            {"cmp": "==", "left": {"user": "is_household_head"}, "right": {"const": False}},
            {
                "cmp": "<=",
                "left": {"user": "applicant_monthly_income"},
                "right": {"lookup": "LT-1", "key": {"household_size": size_key}},
            },
        ]
    }


def test_member_branch_with_household_size_is_caught() -> None:
    """세대원(본인 기준) 갈래가 세대 인원으로 기준표를 찾으면 재추출한다(524 정선 B10·SH B20)."""
    wrong = _member_branch({"derived": "household_size", "scope": "HS-1"})
    head = {
        "all": [
            {"cmp": "==", "left": {"user": "is_household_head"}, "right": {"const": True}},
            {"cmp": "<=", "left": {"const": 1}, "right": {"derived": "household_size"}},
        ]
    }

    assert _is_member_branch_with_size(wrong)
    assert not _is_member_branch_with_size(_member_branch({"const": 1}))
    assert not _is_member_branch_with_size(head)  # 세대주 갈래는 세대 인원이 맞다


def _row(text: str):
    from types import SimpleNamespace

    from oinkoink_ai.schema.codes import LocatorKind

    return SimpleNamespace(locator_kind=LocatorKind.PDF_TABLE_ROW, text=text)


def test_complex_names_keep_only_single_complex_cells() -> None:
    """863 장성: 일정표 칸 「장성영천2, 장성삼계, 장성수산」은 다른 칸 값을 품어 빠진다."""
    from types import SimpleNamespace

    from oinkoink_ai.validate.checks import list_complex_names

    rows = [
        _row("단지명: 장성영천2 | 단지위치: 장성군 장성읍 문화로 21-34"),
        _row("단지명: 장성삼계 | 공급호수: 20"),
        _row("단 지 명: 장성수산"),
        _row("구분: 일정 | 단지명: 장성영천2, 장성삼계, 장성수산"),
        _row("주택명: 주택관리번호"),
    ]
    index = SimpleNamespace(clauses={str(n): r for n, r in enumerate(rows)})

    assert list_complex_names(index) == ["장성삼계", "장성수산", "장성영천2"]


def test_unit_names_joining_complexes_or_addresses_fail() -> None:
    """863: 단지명 둘 이상을 이어 붙인 이름·단지명 없는 주소 이름은 재추출 지시를 낸다."""
    from types import SimpleNamespace

    from oinkoink_ai.extract.convert_data import ConvertedData
    from oinkoink_ai.validate.checks import UNIT_NAME_MIXED, validate_unit_names

    names = ["장성삼계", "장성수산", "장성영천2", "대전도안1단지"]
    units = [
        SimpleNamespace(recruit_unit_id="RU-1", name="장성영천2 장성삼계, 장성수산"),
        SimpleNamespace(recruit_unit_id="RU-2", name="장성 수산"),
        SimpleNamespace(recruit_unit_id="RU-3", name="전남 장성군 장성읍 문화로 21-34"),
        SimpleNamespace(recruit_unit_id="RU-4", name="대전도안 10단지"),
        SimpleNamespace(recruit_unit_id="RU-5", name="장성수산(수산리 504번지)"),
    ]
    converted = ConvertedData(recruit_units=units, keys={"RU-1": "U1", "RU-3": "U3"})

    failures = validate_unit_names(converted, names)

    # 「장성 수산」(하나), 「대전도안 10단지」(1단지 아님), 단지명이 든 주소 괄호는 통과
    assert [(f.target_key, f.reason) for f in failures] == [
        ("U1", UNIT_NAME_MIXED),
        ("U3", UNIT_NAME_MIXED),
    ]
    assert "'장성삼계', '장성수산', '장성영천2'" in failures[0].detail


def test_unit_names_are_not_checked_without_complex_name_cells() -> None:
    """단지명 칸이 없는 공고(매입임대 지역 묶음, 영구임대 단지 하나)는 보지 않는다."""
    from types import SimpleNamespace

    from oinkoink_ai.extract.convert_data import ConvertedData
    from oinkoink_ai.validate.checks import validate_unit_names

    unit = SimpleNamespace(
        recruit_unit_id="RU-1", name="경기도 안산시 단원구 화정로 9번길 영구임대주택"
    )

    assert validate_unit_names(ConvertedData(recruit_units=[unit]), []) == []


def test_notice_totals_from_sentences_and_total_rows() -> None:
    """864: 「총 N세대」 문장과 표의 「합계」 행 숫자를 모은다."""
    from types import SimpleNamespace

    from oinkoink_ai.schema.codes import LocatorKind
    from oinkoink_ai.validate.checks import list_notice_totals

    clauses = {
        "1": SimpleNamespace(
            locator_kind=LocatorKind.PDF_BLOCK, text="공공주택 3개소 총 7세대에 대하여"
        ),
        "2": _row("단지명: 합계 | 건설 호수: 1,120 | 모집호수: 60"),
        "3": _row("단지명: 장성삼계 | 건설 호수: 20"),
    }

    assert sorted(list_notice_totals(SimpleNamespace(clauses=clauses))) == [7, 60, 1120]


def test_allocations_over_notice_total_fail_once_per_group() -> None:
    """864 SH 동작: 「전체」 줄과 호별 줄을 둘 다 배정하면 합이 공고 합계보다 커 재추출 지시를 낸다.
    경로마다 나눈 같은 묶음 id 배정은 한 번만 센다."""
    from types import SimpleNamespace

    from oinkoink_ai.extract.convert_data import ConvertedData
    from oinkoink_ai.validate.checks import ALLOCATION_OVER_TOTAL, validate_allocation_total

    def alloc(units, group=None):
        return SimpleNamespace(units=units, allocation_group_id=group)

    doubled = ConvertedData(supply_allocations=[alloc(n) for n in (1, 2, 4, 1, 2, 1, 1, 1, 1)])
    grouped = ConvertedData(supply_allocations=[alloc(7, "G1") for _ in range(7)] + [alloc(3)])

    [failure] = validate_allocation_total(doubled, [7])
    assert failure.reason == ALLOCATION_OVER_TOTAL and "14" in failure.detail
    assert validate_allocation_total(grouped, [10]) == []
    assert validate_allocation_total(doubled, []) == []
    assert validate_allocation_total(doubled, [7, 200]) == []

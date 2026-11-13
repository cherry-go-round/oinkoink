"""LLM 출력 → 스키마 객체: 키를 id로 바꾸기, 조건식 검사, 근거 id 검사, 상태 달기."""

import json
from dataclasses import replace

import pytest

from oinkoink_ai.extract import build_bundles
from oinkoink_ai.extract.convert import (
    PENDING_TRACK_ID,
    UNKNOWN_COLUMN,
    apply_validation_statuses,
    convert_extraction,
    convert_selection_extraction,
)
from oinkoink_ai.extract.llm_models import (
    LLMExtraction,
    LLMHouseholdMember,
    LLMHouseholdScope,
    LLMLookupAxis,
    LLMLookupCell,
    LLMLookupTable,
    LLMRule,
    LLMSelectionExtraction,
    LLMSelectionMethod,
)
from oinkoink_ai.extract.prompts import (
    build_data_system_prompt,
    build_selection_system_prompt,
    build_system_prompt,
)
from oinkoink_ai.schema.codes import Certainty, FailureReason, JudgmentMethod, ValidationStatus

NV = "NV-TEST-1"


@pytest.fixture
def bundle(make_clause, make_document):
    path = ["■ 입주자격"]
    clauses = [
        make_clause("C-aaaaaaaa-0001", "■ 입주자격", path),
        make_clause(
            "C-aaaaaaaa-0002", "무주택 청년. 부모 범위는 Q&A Ⅰ-1 참조. " + "가" * 300, path
        ),
        make_clause("C-aaaaaaaa-0003", "| 가구원수 | 소득 |", path),
        make_clause(
            "C-aaaaaaaa-0003-r001",
            "가구원수: 1인 | 소득: 3,000,000원",
            path,
            parent_clause_id="C-aaaaaaaa-0003",
        ),
    ]
    return build_bundles(make_document(clauses))[0]


def _rule(**changes) -> LLMRule:
    values = {
        "key": "R1",
        "apply_track_label": "",
        "evidence_clause_ids": ["C-aaaaaaaa-0003-r001"],
        "stage": "APPLY",
        "scope_unit_kind": "RANK",
        "scope_unit_value": "2",
        "subject_label": "2순위 신청자",
        "topic_code": "income",
        "household_scope_key": "HS1",
        "condition_json": json.dumps(
            {
                "cmp": "<=",
                "left": {"agg": "sum", "member": "monthly_income", "scope": "HS1"},
                "right": {
                    "lookup": "LT1",
                    "key": {"household_size": {"derived": "household_size", "scope": "HS1"}},
                },
            }
        ),
        "base_date_json": "",
        "effect_kind": "ELIGIBLE",
        "effect_value": "",
        "grade": "REQUIRED",
        "method": "ENGINE",
        "self_check_question": "",
        "certainty": "CONFIRMED",
        "conflict_group": "",
        "fact_source": "PUBLIC_RECORD",
        "source_label": "본인과 부모 소득 합산 100% 이하",
    }
    return LLMRule(**(values | changes))


def _extraction(*rules: LLMRule, scope_evidence=("C-aaaaaaaa-0002",)) -> LLMExtraction:
    table = LLMLookupTable(
        key="LT1",
        table_kind="INCOME_THRESHOLD",
        variant_code="100PCT",
        apply_track_label="",
        source_clause_id="C-aaaaaaaa-0003-r001",  # 행 id를 줘도 표 id로 고친다
        axes=[LLMLookupAxis(name="household_size", values=["1"])],
        cells=[LLMLookupCell(key=["1"], value=3000000.0)],
        unit="KRW/month",
        origin="IN_NOTICE",
        source_label="소득 기준표",
        evidence_clause_ids=["C-aaaaaaaa-0003"],
    )
    scope = LLMHouseholdScope(
        key="HS1",
        apply_track_label="",
        item="INCOME",
        applies_when_json="",
        members=[
            LLMHouseholdMember(relation="SELF", condition_json=""),
            LLMHouseholdMember(
                relation="PARENT",
                condition_json=json.dumps(
                    {
                        "cmp": "==",
                        "left": {"member": "is_resident_together"},
                        "right": {"const": True},
                    }
                ),
            ),
        ],
        exceptions=[],
        source_label="본인과 부모",
        evidence_clause_ids=list(scope_evidence),
    )
    return LLMExtraction(
        rules=list(rules) or [_rule()],
        lookup_tables=[table],
        household_scopes=[scope],
        unextracted=["[C-aaaaaaaa-0001] 제목 — 조건 아님"],
    )


def test_converts_keys_to_ids(bundle) -> None:
    converted = convert_extraction(_extraction(), bundle, notice_version_id=NV)
    rule, table, scope = (
        converted.rules[0],
        converted.lookup_tables[0],
        converted.household_scopes[0],
    )

    assert not converted.failures
    assert rule.rule_id == "R-aaaaaaaa-B01-01"
    assert rule.household_scope_id == scope.household_scope_id == "HS-aaaaaaaa-B01-01"
    condition = rule.model_dump(mode="json")["condition"]
    assert condition["left"]["scope"] == "HS-aaaaaaaa-B01-01"
    assert condition["right"]["lookup"] == table.lookup_table_id == "LT-aaaaaaaa-B01-01"
    assert rule.base_date.model_dump() == {"notice": "notice_date"}  # 기준일이 없으면 공고일
    assert rule.natural_key == "COMMON|RANK=2|APPLY|INCOME"
    assert (rule.scope_unit.kind, rule.scope_unit.value) == ("RANK", 2)
    assert table.source_clause_ids == ["C-aaaaaaaa-0003"]
    assert table.cells == {"1": 3000000} and table.axes[0].values == [1]
    assert table.natural_key == "INCOME_THRESHOLD|COMMON|100PCT"
    assert scope.natural_key == "COMMON|INCOME|PARENT,SELF"
    assert converted.keys[rule.rule_id] == "R1"


def test_household_scopes_with_same_key_get_condition_hash(bundle) -> None:
    """같은 경로·항목·구성원인데 적용 조건만 다르면 키 끝에 조건식 해시를 붙인다(P22)."""
    extraction = _extraction()
    first = extraction.household_scopes[0]
    when = {"cmp": "==", "left": {"user": "is_married_or_engaged"}, "right": {"const": True}}
    second = first.model_copy(update={"key": "HS2", "applies_when_json": json.dumps(when)})
    extraction = extraction.model_copy(update={"household_scopes": [first, second]})

    converted = convert_extraction(extraction, bundle, notice_version_id=NV)
    keys = [s.natural_key for s in converted.household_scopes]

    assert len(set(keys)) == 2
    for key in keys:
        assert key.startswith("COMMON|INCOME|PARENT,SELF|")
        assert len(key.rsplit("|", 1)[1]) == 8


def test_broken_condition_drops_rule_with_schema_invalid(bundle) -> None:
    broken = _rule(key="R2", condition_json='{"cmp": "<=", "left": {"user": "x"}')
    wrong_grammar = _rule(key="R3", condition_json='{"gt": [1, 2]}')
    converted = convert_extraction(
        _extraction(_rule(), broken, wrong_grammar), bundle, notice_version_id=NV
    )

    assert [r.rule_id for r in converted.rules] == ["R-aaaaaaaa-B01-01"]
    failed = {(f.target_key, f.reason) for f in converted.failures}
    assert failed == {("R2", FailureReason.SCHEMA_INVALID), ("R3", FailureReason.SCHEMA_INVALID)}


def test_unknown_key_is_schema_invalid(bundle) -> None:
    unknown = _rule(household_scope_key="HS9")
    converted = convert_extraction(_extraction(unknown), bundle, notice_version_id=NV)
    failed = {(f.reason, f.detail) for f in converted.failures if f.target_key == "R1"}

    assert (FailureReason.SCHEMA_INVALID, "없는 세대범위 키") in failed


def test_unknown_column_becomes_unsupported(bundle) -> None:
    """목록 밖 칸만 문제면 질문을 만들지 않고 미등록이다(-415). 칸은 판정 불가로 읽힌다."""
    unknown = _rule(
        condition_json=json.dumps(
            {"cmp": "==", "left": {"user": "is_youth"}, "right": {"const": True}}
        ),
        household_scope_key="",  # 세대범위 근거의 참조 미해결(REF_UNRESOLVED)을 피한다
    )
    converted = convert_extraction(_extraction(unknown), bundle, notice_version_id=NV)
    failures = [f for f in converted.failures if f.target_key == "R1"]
    (built,) = converted.rules

    assert [f.reason for f in failures] == [UNKNOWN_COLUMN]
    assert "is_youth" in failures[0].detail and not failures[0].is_code
    assert built.method == JudgmentMethod.UNSUPPORTED
    assert built.certainty == Certainty.NEEDS_REVIEW
    assert built.self_check_question is None
    dumped = built.model_dump(mode="json", by_alias=True)["condition"]
    assert dumped["left"] == {"user": "UNSUPPORTED|is_youth"}
    status = apply_validation_statuses(converted, converted.failures, bundle)
    assert status.rules[0].validation_status == ValidationStatus.PASSED


def test_unknown_evidence_is_no_evidence_and_rule_is_unresolved(bundle) -> None:
    rule = _rule(evidence_clause_ids=["C-aaaaaaaa-0003-r001", "C-zzzzzzzz-0001"])
    extraction = _extraction(rule, scope_evidence=("C-aaaaaaaa-0003",))
    converted = convert_extraction(extraction, bundle, notice_version_id=NV)
    final = apply_validation_statuses(converted, converted.failures, bundle).rules[0]

    assert final.evidence_clause_ids == ["C-aaaaaaaa-0003-r001"]  # 없는 id는 뺀다
    assert final.validation_status == ValidationStatus.UNRESOLVED
    assert final.failure_reasons == [FailureReason.NO_EVIDENCE]


def test_household_scope_with_unresolved_reference_marks_rules(bundle) -> None:
    # 0002의 "Q&A Ⅰ-1"이 풀리지 않았다. 규칙 근거에 없어도 세대범위 근거에 있으면
    # REF_UNRESOLVED(161)
    assert [r.from_clause_id for r in bundle.unresolved_refs] == ["C-aaaaaaaa-0002"]
    converted = convert_extraction(_extraction(), bundle, notice_version_id=NV)
    final = apply_validation_statuses(converted, [], bundle).rules[0]

    assert final.validation_status == ValidationStatus.UNRESOLVED
    assert final.failure_reasons == [FailureReason.REF_UNRESOLVED]


def test_rule_citing_law_appendix_by_method(bundle) -> None:
    """341: 엔진 규칙은 법령 내용이 필요할 수 있어 확인 필요, 자가확인 규칙은 통과."""
    law_bundle = replace(bundle, law_ref_clause_ids=frozenset({"C-aaaaaaaa-0003-r001"}))
    self_check = _rule(
        method="SELF_CHECK",
        condition_json="",
        household_scope_key="",
        self_check_question="수급자에 해당합니까?",
        scope_unit_kind="NONE",
        scope_unit_value="",
    )

    def _finish(rule: LLMRule):
        extraction = _extraction(rule, scope_evidence=("C-aaaaaaaa-0003",))
        converted = convert_extraction(extraction, law_bundle, notice_version_id=NV)
        return apply_validation_statuses(converted, [], law_bundle).rules[0]

    engine = _finish(_rule())
    assert engine.validation_status == ValidationStatus.UNRESOLVED
    assert engine.failure_reasons == [FailureReason.EXTERNAL_DEPENDENCY]
    assert _finish(self_check).validation_status == ValidationStatus.PASSED


def test_value_outside_options_becomes_unsupported(bundle) -> None:
    """코드 칸을 선택지 밖 값과 비교하면 미등록이다(-415, -447 방침)."""
    cmp_rule = _rule(
        key="R1",
        condition_json=json.dumps(
            {"cmp": "==", "left": {"user": "subscription_account_type"}, "right": {"const": "X"}}
        ),
        household_scope_key="",
    )
    in_rule = _rule(
        key="R2",
        condition_json=json.dumps({"in": {"user": "disability_severity"}, "set": ["X"]}),
        household_scope_key="",
        topic_code="DISABLED",
    )
    converted = convert_extraction(_extraction(cmp_rule, in_rule), bundle, notice_version_id=NV)

    assert [f.reason for f in converted.failures] == [UNKNOWN_COLUMN, UNKNOWN_COLUMN]
    assert {r.method for r in converted.rules} == {JudgmentMethod.UNSUPPORTED}


def _contains_rule(condition: dict):
    return _rule(condition_json=json.dumps(condition), household_scope_key="")


def test_contains_on_list_column_stays_engine(bundle) -> None:
    good = {"contains": {"user": "recipient_benefit_types"}, "any_of": ["HOUSING"]}
    converted = convert_extraction(_extraction(_contains_rule(good)), bundle, notice_version_id=NV)
    assert not converted.failures
    assert converted.rules[0].method == JudgmentMethod.ENGINE


@pytest.mark.parametrize(
    "condition",
    [
        {"contains": {"user": "recipient_benefit_types"}, "any_of": ["NO_CODE"]},
        {"contains": {"user": "owns_house"}, "any_of": ["X"]},
        {"cmp": "==", "left": {"user": "recipient_benefit_types"}, "right": {"const": "HOUSING"}},
        {"in": {"user": "registered_disabled_relations"}, "set": ["SELF"]},
    ],
)
def test_wrong_list_comparison_becomes_unsupported(bundle, condition: dict) -> None:
    converted = convert_extraction(
        _extraction(_contains_rule(condition)), bundle, notice_version_id=NV
    )
    assert [f.reason for f in converted.failures] == [UNKNOWN_COLUMN]
    assert converted.rules[0].method == JudgmentMethod.UNSUPPORTED


@pytest.mark.parametrize(
    ("condition", "expected"),
    [
        (
            {"in": {"user": "residence_sigungu"}, "set": ["전라남도 여수시", "광주광역시 북구"]},
            {
                "in": {"user": "residence_sigungu"},
                "set": ["전남광주통합특별시 여수시", "전남광주통합특별시 북구"],
            },
        ),
        (
            {"cmp": "==", "left": {"user": "residence_sido"}, "right": {"const": "강원도"}},
            {
                "cmp": "==",
                "left": {"user": "residence_sido"},
                "right": {"const": "강원특별자치도", "unit": None},
            },
        ),
        (
            {"in": {"user": "workplace_sigungu"}, "set": ["경기도 의정부시"]},
            {"in": {"user": "workplace_sigungu"}, "set": ["경기도 의정부시"]},
        ),
    ],
)
def test_old_sido_names_are_renamed(bundle, condition: dict, expected: dict) -> None:
    """633 여수미평1: LLM이 옛 이름 「전라남도 여수시」로 써도 지역 사전 이름으로 바꾼다."""
    converted = convert_extraction(
        _extraction(_contains_rule(condition)), bundle, notice_version_id=NV
    )
    assert not converted.failures
    dumped = converted.rules[0].model_dump(mode="json", by_alias=True)["condition"]
    assert dumped == expected


def test_no_column_placeholder_is_unsupported_without_failure(bundle) -> None:
    """639: 칸 없는 요건 자리표시는 목록 밖 칸 실패(재추출)가 아니고, 규칙을 미등록으로 둔다."""
    placeholder = {"cmp": "==", "left": {"user": "NO_COLUMN|시설장 추천"}, "right": {"const": True}}
    condition = {
        "all": [
            {
                "cmp": "==",
                "left": {"user": "is_child_welfare_facility_leaver"},
                "right": {"const": True},
            },
            placeholder,
            {"cmp": "==", "left": {"user": "not_in_catalog"}, "right": {"const": True}},
        ]
    }
    converted = convert_extraction(
        _extraction(_contains_rule(condition)), bundle, notice_version_id=NV
    )
    assert [f.reason for f in converted.failures] == [UNKNOWN_COLUMN]  # 목록 밖 칸만 실패
    rule = converted.rules[0]
    assert rule.method == JudgmentMethod.UNSUPPORTED
    assert rule.certainty == Certainty.NEEDS_REVIEW
    users = [
        p["left"]["user"] for p in rule.model_dump(mode="json", by_alias=True)["condition"]["all"]
    ]
    assert users == [
        "is_child_welfare_facility_leaver",
        "NO_COLUMN|시설장 추천",
        "UNSUPPORTED|not_in_catalog",
    ]

    only_placeholder = convert_extraction(
        _extraction(_contains_rule({"all": [condition["all"][0], placeholder]})),
        bundle,
        notice_version_id=NV,
    )
    assert not only_placeholder.failures
    assert only_placeholder.rules[0].method == JudgmentMethod.UNSUPPORTED


def test_self_check_output_becomes_unsupported(bundle) -> None:
    """자가 확인은 쓰지 않는다(-392). LLM이 그래도 내면 질문 없이 미등록이다."""
    rule = _rule(
        method="SELF_CHECK",
        condition_json="",
        household_scope_key="",
        self_check_question="외국인이 아니거나 재외국민 주민등록신고자입니까?",
        scope_unit_kind="NONE",
        scope_unit_value="",
        base_date_json='{"context": "apply_date"}',
    )
    converted = convert_extraction(_extraction(rule), bundle, notice_version_id=NV)
    built = converted.rules[0]

    assert not converted.failures
    assert built.method == JudgmentMethod.UNSUPPORTED
    assert built.certainty == Certainty.NEEDS_REVIEW
    assert built.self_check_question is None and built.self_check_answer_type is None
    assert built.scope_unit is None and built.base_date.model_dump() == {"context": "apply_date"}


def test_wrong_code_value_is_schema_invalid(bundle) -> None:
    # 코드값은 구조화 출력에서 문자열로 받는다(grammar 크기 제한). 틀린 값은 변환에서 걸린다
    lower = _rule(key="R2", stage="apply")
    bad_scope = _rule(key="R3", scope_unit_kind="LEVEL")
    converted = convert_extraction(
        _extraction(_rule(), lower, bad_scope), bundle, notice_version_id=NV
    )

    assert [converted.keys[r.rule_id] for r in converted.rules] == ["R1"]
    assert {f.target_key for f in converted.failures} == {"R2", "R3"}
    assert all(f.reason == FailureReason.SCHEMA_INVALID for f in converted.failures)


def test_system_prompt_lists_code_values() -> None:
    prompt = build_system_prompt()

    assert "- rules.stage: APPLY · VERIFY" in prompt
    assert "applicant_monthly_income" in prompt and "{code_values}" not in prompt


def test_data_prompt_lists_data_codes_only() -> None:
    prompt = build_data_system_prompt()

    assert "- rent_conditions.rent_structure: DEPOSIT_MONTHLY · JEONSE" in prompt
    assert "rules.stage" not in prompt and "{code_values}" not in prompt


def _selection(**changes) -> LLMSelectionMethod:
    detail = {
        "tie_breaker": "동일 순위 경합 시 배점 다득점 순, 동점이면 추첨",
        "rank_mode": "APPLICANT_CHOICE",
        "rank_changeable": False,
        "waitlist_validity": {"value": 60, "unit": "DAYS", "start_event": "WINNER_ANNOUNCE"},
    }
    values = dict(
        apply_track_label="",
        steps=["RANK", "POINTS", "LOTTERY"],
        detail_json=json.dumps(detail, ensure_ascii=False),
        evidence_clause_ids=["C-aaaaaaaa-0002"],
    )
    return LLMSelectionMethod(**(values | changes))


def _convert_selection(bundle, *methods: LLMSelectionMethod):
    return convert_selection_extraction(
        LLMSelectionExtraction(selection_methods=list(methods)), bundle
    )


def test_selection_detail_with_unknown_field_is_schema_invalid(bundle) -> None:
    converted = _convert_selection(bundle, _selection(detail_json='{"interview": true}'))

    assert converted.selection_methods[0].steps == ["RANK", "POINTS", "LOTTERY"]
    assert "detail_json 칸 ['interview']" in converted.failures[0].detail


def test_selection_method_waits_for_track(bundle) -> None:
    converted = _convert_selection(bundle, _selection(apply_track_label="YOUTH|GENERAL|DEFAULT"))

    [method] = converted.selection_methods
    assert not converted.failures
    assert method.selection_method_id == "SM-aaaaaaaa-B01-01"
    assert method.apply_track_id == PENDING_TRACK_ID  # 경로 id는 P6b가 붙인다
    assert converted.track_labels[method.selection_method_id] == "YOUTH|GENERAL|DEFAULT"
    assert method.rank_changeable is False
    assert method.waitlist_validity.model_dump(mode="json") == {
        "value": 60,
        "unit": "DAYS",
        "start_event": "WINNER_ANNOUNCE",
        "no_limit": False,
    }


def test_unknown_selection_step_becomes_other(bundle) -> None:
    converted = _convert_selection(bundle, _selection(steps=["RANK", "INTERVIEW"]))

    assert converted.selection_methods[0].steps == ["RANK", "OTHER"]
    assert converted.failures[0].reason == FailureReason.SCHEMA_INVALID  # 재추출에 이유를 넣는다


@pytest.mark.parametrize(
    ("source_label", "expected"),
    [
        ("⑤ 납입횟수 가", "⑤ 납입횟수"),  # 단계 글자를 뗀다
        ("④ 소득수준 50% 이하 (2순위)", "④ 소득수준 50% 이하"),
        ("② 부모 무주택 여부", "② 부모 무주택 여부"),
    ],
)
def test_points_item_label(bundle, source_label: str, expected: str) -> None:
    points = _rule(
        effect_kind="ADD_POINTS",
        effect_value="3",
        topic_code="POINTS_SUBSCRIPTION_1",
        stage="SELECT",
        source_label=source_label,
    )
    converted = convert_extraction(_extraction(points), bundle, notice_version_id=NV)

    [rule] = converted.rules
    assert (rule.points_item, rule.points_item_label) == ("POINTS_SUBSCRIPTION", expected)


def test_selection_prompt_lists_steps_and_detail_fields() -> None:
    prompt = build_selection_system_prompt()

    assert "- selection_methods.steps: ELIGIBILITY · PRIORITY · RANK" in prompt
    assert "waitlist_validity" in prompt and "{selection_fields}" not in prompt


def test_selection_prompt_explains_transfer_fields() -> None:
    prompt = build_selection_system_prompt()

    assert "shortfall_transfer" in prompt and "rejected_transfer" in prompt
    assert "경로 전환이 아니므로" in prompt


def test_rule_keeps_topic_code_in_upper_case(bundle) -> None:
    converted = convert_extraction(_extraction(), bundle, notice_version_id=NV)

    assert converted.rules[0].topic_code == "INCOME"
    assert converted.rules[0].natural_key.endswith("|INCOME")


def test_condition_prompt_keeps_table_name_free_of_notes() -> None:
    assert "추출 메모를 덧붙이지 않습니다" in build_system_prompt()


def _percent_extraction() -> LLMExtraction:
    """648-v1: 공고에 금액이 없어 비율로 낸 소득 기준표(김제 3인 이상 80·90%)."""
    extraction = _extraction()
    table = extraction.lookup_tables[0].model_copy(
        update={
            "axes": [LLMLookupAxis(name="household_size", values=["1", "3"])],
            "cells": [LLMLookupCell(key=["1"], value=90.0), LLMLookupCell(key=["3"], value=80.0)],
            "unit": "percent",
            "origin": "EXTERNAL",
        }
    )
    return extraction.model_copy(update={"lookup_tables": [table]})


def test_percent_income_table_is_filled_from_urban_income(bundle) -> None:
    year_bundle = replace(
        bundle, text=bundle.text + "\n2025년 도시근로자 가구원수별 가구당 월평균 소득"
    )

    converted = convert_extraction(_percent_extraction(), year_bundle, notice_version_id=NV)

    table = converted.lookup_tables[0]
    assert table.cells == {"1": 3432027, "3": 6534743}
    assert table.unit == "KRW/month"
    assert table.origin == "EXTERNAL"
    assert not [f for f in converted.failures if f.target_key == "LT1"]


def test_percent_income_table_without_year_is_external_dependency(bundle) -> None:
    converted = convert_extraction(_percent_extraction(), bundle, notice_version_id=NV)

    failure = next(f for f in converted.failures if f.target_key == "LT1")
    assert failure.reason == FailureReason.EXTERNAL_DEPENDENCY
    assert converted.lookup_tables[0].unit == "percent"  # 금액 비교에 쓰이지 않게 실패로 남긴다

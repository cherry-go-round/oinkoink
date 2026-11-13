"""서류·전환 기준 추출(286): 묶음 고르기, 변환, 숫자 대조, 재추출.

GMS는 부르지 않는다(가짜 LLM). 숫자 대조는 실제 제주 조항 원문으로 본다.
"""

import json
from types import SimpleNamespace

from oinkoink_ai.extract import (
    build_bundles,
    extract_conversion_rules,
    extract_documents,
    relabel_clause_kinds,
)
from oinkoink_ai.extract.bundles import CONVERSION_BUNDLE_ID, SELECTION_BUNDLE_ID
from oinkoink_ai.extract.convert_docs import convert_conversion_extraction, convert_doc_extraction
from oinkoink_ai.extract.llm_models import (
    LLMConversionExtraction,
    LLMConversionRule,
    LLMDocExtraction,
    LLMDocRequirement,
)
from oinkoink_ai.extract.prompts import build_conversion_system_prompt, build_doc_system_prompt
from oinkoink_ai.schema.codes import (
    ClauseKind,
    FailureReason,
    JudgmentMethod,
    ValidationStatus,
)
from oinkoink_ai.validate.checks import create_doc_validator

NV = "NV-M08-1"
DOC_BUNDLE = "DOC-B10"
RATE_CLAUSE = "C-b40127b8-0020"
LIMIT_CLAUSE_TEXT = "전환한도"


class _FakeLLM:
    def __init__(self, *outputs):
        self.outputs = list(outputs)
        self.formats: list[type] = []
        self.messages = self

    def parse(self, **kwargs):
        self.formats.append(kwargs["output_format"])
        return SimpleNamespace(
            parsed_output=self.outputs.pop(0),
            stop_reason="end_turn",
            usage=SimpleNamespace(input_tokens=1000, output_tokens=500),
            _request_id="req_1",
        )


def _doc(evidence: list[str], **changes) -> LLMDocRequirement:
    values = dict(
        name="주민등록등본",
        source_label="주민등록표등본",
        subject="SELF",
        apply_track_label="",
        doc_stage="REVIEW",
        acquire_types=["EXTERNAL_ISSUE"],
        condition_json="",
        method="ENGINE",
        self_check_question="",
        supports_topic_codes=[],
        detail_json="{}",
        evidence_clause_ids=evidence,
    )
    return LLMDocRequirement(**(values | changes))


def _conversion(**changes) -> LLMConversionRule:
    values = dict(
        applies_to_kind="NOTICE",
        applies_to_ref="",
        applies_if_key="ALL",
        direction="DEPOSIT_INCREASE",
        annual_rate="0.06",
        step_amount="100000",
        limit_kind="RATIO_OF_RENT",
        limit_value="0.6",
        rent_floor="",
        formula_text="",
        rounding="",
        evidence_clause_ids=[RATE_CLAUSE],
    )
    return LLMConversionRule(**(values | changes))


def _ids(bundles) -> set[str]:
    return {b.bundle_id for b in bundles}


def _find(bundles, bundle_id: str):
    return next(b for b in bundles if b.bundle_id == bundle_id)


def _first_clause(bundle) -> str:
    return bundle.clause_ids[0]


# 묶음 고르기


def test_jeju_doc_lists_become_doc_bundles(jeju_bundles) -> None:
    docs = _find(jeju_bundles, DOC_BUNDLE)

    assert {"DOC-B10", "DOC-B11"} <= _ids(jeju_bundles)
    assert docs.is_extract_target
    # 표 밖의 공통 안내만 붙는다. 긴 MyMy 안내(-0051)는 넣지 않는다
    attached = {a.clause_id for a in docs.attachments}
    assert {"C-b40127b8-0048", "C-b40127b8-0050"} <= attached
    assert "C-b40127b8-0051" not in attached
    assert "C-b40127b8-0048" in docs.evidence_ids
    assert docs.text.startswith("## DOC-B10 ")  # 기록 재생은 첫 줄의 묶음 id로 찾는다
    assert docs.evidence_ids
    # 원래 묶음의 건너뜀 표시는 그대로다(조건·데이터 재생이 달라지지 않는다)
    assert not _find(jeju_bundles, "B10").is_extract_target


def test_jeju_conversion_bundle_collects_notice_and_qna(jeju_bundles) -> None:
    conversion = _find(jeju_bundles, CONVERSION_BUNDLE_ID)

    assert RATE_CLAUSE in conversion.clause_ids
    assert LIMIT_CLAUSE_TEXT in conversion.text  # 한도는 Q&A에만 있다
    assert conversion.text.startswith("## CONVERSION ")
    assert set(conversion.clause_ids) <= conversion.evidence_ids


def test_selection_stays_last_and_ignores_new_bundles(jeju_bundles) -> None:
    assert jeju_bundles[-1].bundle_id == SELECTION_BUNDLE_ID


def test_non_doc_titles_are_not_doc_bundles(make_clause, make_document) -> None:
    """별표·서류제출대상자 선정 절은 제목에 "서류"·"별표"가 있어도 서류 목록이 아니다."""
    long_text = "가" * 400
    clauses = [
        make_clause("C-aaaaaaaa-0001", long_text, ["별표 1 임대금액 상세 안내"]),
        make_clause("C-aaaaaaaa-0002", long_text, ["■ 서류제출대상자 선정방법"]),
        make_clause("C-aaaaaaaa-0003", long_text, ["8. 제출서류", "■ 기본서류"]),
    ]
    bundles = build_bundles(make_document(clauses))
    doc_bundles = [b for b in bundles if b.bundle_id.startswith("DOC-")]

    assert [b.section_path[-1] for b in doc_bundles] == ["■ 기본서류"]


def test_condition_bundle_with_proof_title_is_read_twice(make_clause, make_document) -> None:
    """전북 "1순위 대상자 추가 입증서류"는 조건 묶음이면서 서류 목록이다."""
    text = "수급자 증명서를 내지 않으면 신청할 수 없습니다. " + "가" * 400
    clause = make_clause("C-aaaaaaaa-0001", text, ["■ 1순위 대상자 추가 입증서류"])
    bundles = build_bundles(make_document([clause]))

    original = next(b for b in bundles if b.bundle_id == "B01")
    assert original.clause_kind == ClauseKind.CONDITION and original.is_extract_target
    assert "DOC-B01" in _ids(bundles)


def test_guide_bundle_with_doc_table_is_doc_list(make_clause, make_document) -> None:
    """전북 "방문신청 시 본인 확인서류"는 안내 묶음이지만 서류 표다."""
    text = "본인 신분증, 인감증명서, 위임장, 주민등록표등본 " + "가" * 400
    clause = make_clause("C-aaaaaaaa-0001", text, ["■ 방문신청 시 신청자 본인 확인서류"])
    bundles = build_bundles(make_document([clause]))

    assert not _find(bundles, "B01").is_extract_target  # 안내 묶음 표시는 그대로다
    assert _find(bundles, "DOC-B01").is_extract_target


def test_guide_bundle_without_doc_names_is_not_doc_list(make_clause, make_document) -> None:
    clause = make_clause(
        "C-aaaaaaaa-0001",
        "방문하여 접수합니다. 신분증을 지참합니다. " + "가" * 400,
        ["■ 방문 접수 안내"],
    )
    assert "DOC-B01" not in _ids(build_bundles(make_document([clause])))


def test_doc_under_review_title_is_review_even_if_llm_says_apply(
    make_clause, make_document
) -> None:
    """SH "심사서류 제출안내 > 계층별 제출 서류"에서 계층마다 단계가 다르게 나왔다."""
    clause = make_clause(
        "C-aaaaaaaa-0001", "재학증명서 " + "가" * 400, ["O7 심사서류 제출안내", "계층별 제출 서류"]
    )
    bundle = _find(build_bundles(make_document([clause])), "DOC-B01")
    output = LLMDocExtraction(doc_requirements=[_doc(["C-aaaaaaaa-0001"], doc_stage="APPLY")])

    doc = convert_doc_extraction(output, bundle, notice_version_id=NV).doc_requirements[0]

    assert doc.doc_stage == "REVIEW"
    assert doc.natural_key.endswith("|REVIEW")


def test_stage_fix_covers_sh_titles_but_not_lh_common_docs(make_clause, make_document) -> None:
    """SH "계층별 제출 서류"·"공통 제출"은 심사 서류고, 전북 "■ 공통 제출서류"는 신청 때 낸다."""
    stages = {}
    for path in (["계층별 제출 서류", "▶ 청년"], ["공통 제출"], ["6 신청서류", "■ 공통 제출서류"]):
        text = "주민등록표등본, 인감증명서, 신분증 " + "가" * 400
        clause = make_clause("C-aaaaaaaa-0001", text, path)
        bundle = _find(build_bundles(make_document([clause])), "DOC-B01")
        output = LLMDocExtraction(doc_requirements=[_doc(["C-aaaaaaaa-0001"], doc_stage="APPLY")])
        converted = convert_doc_extraction(output, bundle, notice_version_id=NV)
        stages[path[-1]] = converted.doc_requirements[0].doc_stage

    assert stages == {"▶ 청년": "REVIEW", "공통 제출": "REVIEW", "■ 공통 제출서류": "APPLY"}


def test_schedule_table_in_condition_bundle_is_read_as_data(make_clause, make_document) -> None:
    """전북 "■ 순위별 신청일정"은 "순위" 때문에 조건 묶음이다. 규칙 묶음은 그대로 둔다."""
    text = "| 신청접수 | 계약체결 |\n| 10.12 ~ 10.14 | 11.17 | " + "가" * 400
    clause = make_clause("C-aaaaaaaa-0001", text, ["5 신청일정", "■ 순위별 신청일정"])
    bundles = build_bundles(make_document([clause]))

    original = _find(bundles, "B01")
    schedule = _find(bundles, "SCH-B01")
    assert original.clause_kind == ClauseKind.CONDITION and original.is_extract_target
    assert schedule.clause_kind == ClauseKind.DATA and schedule.is_extract_target
    assert schedule.text.startswith("## SCH-B01 ")
    assert schedule.evidence_ids == {"C-aaaaaaaa-0001"}


def test_schedule_title_without_dates_is_not_read(make_clause, make_document) -> None:
    clause = make_clause(
        "C-aaaaaaaa-0001", "계약체결 일정은 별도 안내 " + "가" * 400, ["■ 순위별 모집일정"]
    )
    assert "SCH-B01" not in _ids(build_bundles(make_document([clause])))


def test_relabel_keeps_condition_for_schedule_bundle(make_clause, make_document) -> None:
    clause = make_clause("C-aaaaaaaa-0001", "10.12 ~ 10.14 " + "가" * 400, ["■ 순위별 신청일정"])
    document = make_document([clause])
    relabeled = relabel_clause_kinds(document.clauses, build_bundles(document))

    assert relabeled[0].clause_kind == ClauseKind.CONDITION


def test_no_conversion_clause_means_no_bundle(make_clause, make_document) -> None:
    clause = make_clause("C-aaaaaaaa-0001", "가" * 400, ["■ 임대조건"])
    assert CONVERSION_BUNDLE_ID not in _ids(build_bundles(make_document([clause])))


def test_long_conversion_clause_is_left_out_by_limit(make_clause, make_document) -> None:
    clauses = [
        make_clause("C-aaaaaaaa-0001", "상호전환 " + "가" * 400, ["■ 임대조건"]),
        make_clause("C-aaaaaaaa-0002", "상호전환 " + "나" * 20000, ["별표 1"]),
    ]
    conversion = _find(build_bundles(make_document(clauses)), CONVERSION_BUNDLE_ID)

    assert conversion.clause_ids == ["C-aaaaaaaa-0001"]


def test_relabel_ignores_doc_and_conversion_bundles(make_clause, make_document) -> None:
    guide = make_clause("C-aaaaaaaa-0001", "상호전환 안내 " + "가" * 400, ["■ 유의사항"])
    document = make_document([guide])
    relabeled = relabel_clause_kinds(document.clauses, build_bundles(document))

    assert relabeled[0].clause_kind == ClauseKind.GUIDE


def test_prompts_fill_every_placeholder() -> None:
    for prompt in (build_doc_system_prompt(), build_conversion_system_prompt()):
        assert "{columns}" not in prompt and "{code_values}" not in prompt
    assert "has_children(" in build_doc_system_prompt()


# 변환


def test_doc_converts_detail_and_keeps_side_values(jeju_bundles) -> None:
    bundle = _find(jeju_bundles, DOC_BUNDLE)
    evidence = [_first_clause(bundle)]
    detail = (
        '{"issue_anchor": "NOTICE_DATE", "issue_window": {"kind": "AFTER"},'
        ' "form_label": "[별지 제1호]", "issuer": "주민센터"}'
    )
    output = LLMDocExtraction(
        doc_requirements=[
            _doc(
                evidence,
                detail_json=detail,
                apply_track_label="YOUTH",
                supports_topic_codes=["residence"],
            )
        ]
    )

    converted = convert_doc_extraction(output, bundle, notice_version_id=NV)
    doc = converted.doc_requirements[0]

    assert not converted.failures
    assert doc.issuer == "주민센터" and doc.issue_window.kind == "AFTER"
    assert doc.natural_key == "주민등록등본|SELF|REVIEW"
    assert doc.condition is None and doc.validation_status == ValidationStatus.PASSED
    assert converted.track_labels[doc.doc_requirement_id] == "YOUTH"
    assert converted.supports_topics[doc.doc_requirement_id] == ["RESIDENCE"]
    assert converted.form_labels[doc.doc_requirement_id] == "[별지 제1호]"


def test_doc_condition_is_parsed(jeju_bundles) -> None:
    bundle = _find(jeju_bundles, DOC_BUNDLE)
    condition = '{"cmp": "==", "left": {"user": "has_children"}, "right": {"const": true}}'
    output = LLMDocExtraction(
        doc_requirements=[_doc([_first_clause(bundle)], condition_json=condition)]
    )

    converted = convert_doc_extraction(output, bundle, notice_version_id=NV)

    assert not converted.failures
    assert converted.doc_requirements[0].condition is not None


def test_unreadable_condition_never_becomes_all_applicants(jeju_bundles) -> None:
    """못 읽은 조건을 비우면 "모든 신청자"가 된다. UNSUPPORTED와 원문으로 남긴다."""
    bundle = _find(jeju_bundles, DOC_BUNDLE)
    condition = '{"cmp": "==", "left": {"user": "no_such_column"}, "right": {"const": true}}'
    llm = _FakeLLM(
        *[
            LLMDocExtraction(
                doc_requirements=[_doc([_first_clause(bundle)], condition_json=condition)]
            )
        ]
        * 2
    )

    result = extract_documents(bundle, llm=llm, model="m", notice_version_id=NV)
    doc = result.doc_requirements[0]

    assert len(result.calls) == 2  # 1회 재추출
    assert doc.method == JudgmentMethod.UNSUPPORTED and doc.condition is None
    assert doc.reason_text == "주민등록표등본"
    assert doc.validation_status == ValidationStatus.UNRESOLVED


def test_bad_codes_are_schema_invalid(jeju_bundles) -> None:
    bundle = _find(jeju_bundles, DOC_BUNDLE)
    evidence = [_first_clause(bundle)]
    output = LLMDocExtraction(
        doc_requirements=[
            _doc(evidence, subject="친구"),
            _doc(evidence, doc_stage="LATER"),
            _doc(evidence, acquire_types=[]),
            _doc(evidence, detail_json='{"no_such_field": 1}'),
        ]
    )

    converted = convert_doc_extraction(output, bundle, notice_version_id=NV)

    assert {f.reason for f in converted.failures} == {FailureReason.SCHEMA_INVALID}
    assert len({f.target_key for f in converted.failures}) == 4


def test_missing_evidence_is_no_evidence(jeju_bundles) -> None:
    bundle = _find(jeju_bundles, DOC_BUNDLE)
    output = LLMDocExtraction(doc_requirements=[_doc(["C-b40127b8-9999"])])

    converted = convert_doc_extraction(output, bundle, notice_version_id=NV)

    assert FailureReason.NO_EVIDENCE in {f.reason for f in converted.failures}
    assert not converted.doc_requirements


def test_conversion_converts_units_and_defaults(jeju_bundles) -> None:
    bundle = _find(jeju_bundles, CONVERSION_BUNDLE_ID)
    output = LLMConversionExtraction(conversion_rules=[_conversion(annual_rate="6%")])

    converted = convert_conversion_extraction(output, bundle, notice_version_id=NV)
    rule = converted.conversion_rules[0]

    assert not converted.failures
    assert rule.annual_rate == 0.06 and rule.step_amount == 100000
    assert rule.limit.kind == "RATIO_OF_RENT" and rule.limit.value == 0.6
    assert rule.applies_to.ref == NV
    assert rule.rounding == "FLOOR_WON"  # 공고에 없으면 원 미만 절사(API 명세 A18)
    assert rule.natural_key == "NOTICE|DEPOSIT_INCREASE"


def test_conversion_key_names_target_and_condition(jeju_bundles) -> None:
    bundle = _find(jeju_bundles, CONVERSION_BUNDLE_ID)
    output = LLMConversionExtraction(
        conversion_rules=[
            _conversion(applies_to_kind="HOUSE_TYPE", applies_to_ref="29S", applies_if_key="RANK=1")
        ]
    )

    rule = convert_conversion_extraction(output, bundle, notice_version_id=NV).conversion_rules[0]

    assert rule.applies_to.ref == "29S"
    assert rule.natural_key == "HOUSE_TYPE|29S|RANK=1|DEPOSIT_INCREASE"


# 숫자 대조·재추출


def test_conversion_values_checked_against_source(jeju_bundles, jeju_documents) -> None:
    bundle = _find(jeju_bundles, CONVERSION_BUNDLE_ID)
    validate = create_doc_validator(jeju_documents)
    wrong = LLMConversionExtraction(
        conversion_rules=[_conversion(annual_rate="0.07", step_amount="130000", limit_kind="")]
    )
    right = LLMConversionExtraction(conversion_rules=[_conversion(limit_kind="")])

    failures = validate(convert_conversion_extraction(wrong, bundle, notice_version_id=NV), bundle)
    details = " ".join(f.detail for f in failures)

    assert "annual_rate" in details and "step_amount" in details
    assert not validate(convert_conversion_extraction(right, bundle, notice_version_id=NV), bundle)


def test_failing_conversion_is_retried_then_dropped(jeju_bundles, jeju_documents) -> None:
    bundle = _find(jeju_bundles, CONVERSION_BUNDLE_ID)
    wrong = LLMConversionExtraction(
        conversion_rules=[_conversion(annual_rate="0.07", limit_kind="")]
    )
    llm = _FakeLLM(wrong, wrong)

    result = extract_conversion_rules(
        bundle,
        llm=llm,
        model="m",
        notice_version_id=NV,
        validate=create_doc_validator(jeju_documents),
    )

    assert len(result.calls) == 2 and llm.formats == [LLMConversionExtraction] * 2
    assert not result.conversion_rules and result.failures


def test_failing_doc_days_are_kept_unresolved(jeju_bundles, jeju_documents) -> None:
    """서류는 빠지면 신청자가 놓치므로 버리지 않는다."""
    bundle = _find(jeju_bundles, DOC_BUNDLE)
    detail = '{"issue_anchor": "SUBMIT_DATE", "issue_window": {"kind": "WITHIN_DAYS", "days": 987}}'
    output = LLMDocExtraction(doc_requirements=[_doc([_first_clause(bundle)], detail_json=detail)])
    llm = _FakeLLM(output, output)

    result = extract_documents(
        bundle,
        llm=llm,
        model="m",
        notice_version_id=NV,
        validate=create_doc_validator(jeju_documents),
    )

    assert result.doc_requirements[0].validation_status == ValidationStatus.UNRESOLVED
    assert llm.formats == [LLMDocExtraction] * 2


def test_doc_message_lists_points_items(make_clause, make_document) -> None:
    """398: 서류 호출은 다른 호출의 코드를 모르므로 입력 끝에 이 공고의 배점 항목을 붙인다."""
    clause = make_clause("C-aaaaaaaa-0001", "청약순위확인서 " + "가" * 400, ["6 제출서류"])
    bundle = _find(build_bundles(make_document([clause])), "DOC-B01")
    llm = _FakeLLM(LLMDocExtraction(doc_requirements=[]))
    contents: list[str] = []
    parse = llm.parse

    def capture(**kwargs):
        contents.append(kwargs["messages"][0]["content"])
        return parse(**kwargs)

    llm.parse = capture

    extract_documents(
        bundle,
        llm=llm,
        model="m",
        notice_version_id=NV,
        points_lines=["POINTS_SUBSCRIPTION: 청약 납입 횟수"],
    )

    assert contents[0].endswith(
        "### 이 공고의 배점 항목 (코드: 원문 이름)\n- POINTS_SUBSCRIPTION: 청약 납입 횟수"
    )


def test_doc_message_lists_rank_items_after_points(make_clause, make_document) -> None:
    """652: 순위 규칙이 지어 쓴 topic(OTHER_*)을 서류 호출이 같이 쓰게 순위 항목을 붙인다."""
    clause = make_clause("C-aaaaaaaa-0001", "신청자격 증명서 " + "가" * 400, ["6 제출서류"])
    bundle = _find(build_bundles(make_document([clause])), "DOC-B01")
    llm = _FakeLLM(LLMDocExtraction(doc_requirements=[]))
    contents: list[str] = []
    parse = llm.parse

    def capture(**kwargs):
        contents.append(kwargs["messages"][0]["content"])
        return parse(**kwargs)

    llm.parse = capture

    extract_documents(
        bundle,
        llm=llm,
        model="m",
        notice_version_id=NV,
        points_lines=["POINTS_SUBSCRIPTION: 청약 납입 횟수"],
        rank_lines=["WELFARE_BASIC: 일반공급 1순위 가목", "OTHER_MERIT: 일반공급 1순위 나목"],
    )

    assert contents[0].endswith(
        "### 이 공고의 배점 항목 (코드: 원문 이름)\n- POINTS_SUBSCRIPTION: 청약 납입 횟수\n\n"
        "### 이 공고의 순위 항목 (코드: 원문 이름)\n"
        "- WELFARE_BASIC: 일반공급 1순위 가목\n- OTHER_MERIT: 일반공급 1순위 나목"
    )


def test_points_selected_condition_converts(make_clause, make_document) -> None:
    clause = make_clause("C-aaaaaaaa-0001", "청약순위확인서 " + "가" * 400, ["6 제출서류"])
    bundle = _find(build_bundles(make_document([clause])), "DOC-B01")
    condition = {"cmp": "==", "left": {"points_selected": "POINTS_A"}, "right": {"const": True}}
    output = LLMDocExtraction(
        doc_requirements=[_doc(["C-aaaaaaaa-0001"], condition_json=json.dumps(condition))]
    )

    converted = convert_doc_extraction(output, bundle, notice_version_id=NV)

    assert not converted.failures
    assert converted.doc_requirements[0].method == JudgmentMethod.ENGINE
    assert converted.doc_requirements[0].condition is not None


def test_doc_prompt_explains_points_only_documents() -> None:
    system = build_doc_system_prompt()

    assert '"points_selected": "코드"' in system
    assert "배점은 사용자가 고르지 않고 판정이 정합니다" in system
    assert "SELF_CHECK" not in system
    assert "코드를 지어내지 않습니다" in system
    assert "다른 용도로도 내는 서류는 배점 증빙이어도" in system
    assert "받으려는 사람만 낸다고 명시하면" in system
    assert "용도: 가점 확인" in system


def test_self_check_doc_output_becomes_unsupported(make_clause, make_document) -> None:
    """자가 확인은 쓰지 않는다(-392). 원문 조건은 reason_text로 남고 질문은 나가지 않는다."""
    clause = make_clause("C-aaaaaaaa-0001", "청약순위확인서 " + "가" * 400, ["6 제출서류"])
    bundle = _find(build_bundles(make_document([clause])), "DOC-B01")
    output = LLMDocExtraction(
        doc_requirements=[
            _doc(["C-aaaaaaaa-0001"], method="SELF_CHECK", self_check_question="해당합니까?")
        ]
    )

    converted = convert_doc_extraction(output, bundle, notice_version_id=NV)
    (doc,) = converted.doc_requirements

    assert doc.method == JudgmentMethod.UNSUPPORTED and doc.self_check_question is None
    assert doc.reason_text


def test_procedure_table_with_dates_is_read_as_schedule(make_clause, make_document) -> None:
    """SH 절차도에만 "최종 당첨자 발표: 1. 29. 16시 이후"가 있다(411)."""
    text = "| 서류심사 대상자 발표 |\n| 9. 21. 16시 |\n| 최종 당첨자 발표 |\n| 1. 29. 16시 | "
    clause = make_clause("C-aaaaaaaa-0001", text + "가" * 400, ["소득·자산 심사업무 처리 절차도"])

    assert "SCH-B01" in _ids(build_bundles(make_document([clause])))

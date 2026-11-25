"""중복 제한·공고 행동 추출(286): 묶음 고르기, 변환, 재추출. GMS는 부르지 않는다(가짜 LLM)."""

from types import SimpleNamespace

from oinkoink_ai.extract import (
    build_bundles,
    extract_duplicate_restrictions,
    extract_notice_actions,
)
from oinkoink_ai.extract.bundles import ACTIONS_BUNDLE_ID, DUPLICATE_BUNDLE_ID, SELECTION_BUNDLE_ID
from oinkoink_ai.extract.convert_docs import (
    convert_duplicate_extraction,
    convert_notice_action_extraction,
)
from oinkoink_ai.extract.llm_models import (
    LLMDuplicateExtraction,
    LLMDuplicateRestriction,
    LLMNoticeAction,
    LLMNoticeActionExtraction,
    LLMReleaseEvent,
)
from oinkoink_ai.extract.prompts import (
    build_duplicate_system_prompt,
    build_notice_action_system_prompt,
)
from oinkoink_ai.schema.codes import FailureReason, ValidationStatus

NV = "NV-M08-1"
QNA_RESTRICTION = "C-52279bd5-0019"  # 제주 Q&A "동일유형(청년) 타 매입임대주택공고의 신청이 불가"


class _FakeLLM:
    def __init__(self, *outputs):
        self.outputs = list(outputs)
        self.formats: list[type] = []
        self.contents: list[str] = []
        self.messages = self

    def parse(self, **kwargs):
        self.formats.append(kwargs["output_format"])
        self.contents.append(kwargs["messages"][0]["content"])
        return SimpleNamespace(
            parsed_output=self.outputs.pop(0),
            stop_reason="end_turn",
            usage=SimpleNamespace(input_tokens=1000, output_tokens=100),
            _request_id="req_1",
        )


def _find(bundles, bundle_id: str):
    return next(b for b in bundles if b.bundle_id == bundle_id)


def _restriction(evidence: list[str], **changes) -> LLMDuplicateRestriction:
    values = dict(
        restriction_codes=["RESERVE_HOLD", "DOC_SUBMITTED"],
        compare_basis="SAME_PRODUCT",
        same_type_source_text="동일유형(청년) 타 매입임대주택공고",
        release_events=[
            LLMReleaseEvent(restriction_code="DOC_SUBMITTED", event="WINNER_ANNOUNCE"),
            LLMReleaseEvent(restriction_code="RESERVE_HOLD", event="CONTRACT"),
        ],
        region_scope="",
        evidence_clause_ids=evidence,
    )
    return LLMDuplicateRestriction(**(values | changes))


def _action(evidence: list[str], **changes) -> LLMNoticeAction:
    values = dict(
        action_kind="DOC_SUBMIT",
        apply_status="서류제출 대상자",
        apply_track_label="",
        method_text="청약플러스 업로드",
        source_label="서류 제출",
        evidence_clause_ids=evidence,
    )
    return LLMNoticeAction(**(values | changes))


# 묶음


def test_jeju_duplicate_bundle_reads_qna_and_skips_consent_forms(jeju_bundles) -> None:
    bundle = _find(jeju_bundles, DUPLICATE_BUNDLE_ID)

    assert QNA_RESTRICTION in bundle.clause_ids
    assert bundle.text.startswith("## DUPLICATE ")  # 기록 재생은 첫 줄의 묶음 id로 찾는다
    assert "중복입주 확인" not in bundle.text  # 개인정보 동의서 문구
    assert "중복 입주 확인" not in bundle.text


def test_jeju_actions_bundle_is_capped_and_skips_doc_lists(jeju_bundles) -> None:
    bundle = _find(jeju_bundles, ACTIONS_BUNDLE_ID)

    assert bundle.text.startswith("## ACTIONS ")
    assert "C-b40127b8-0054" not in bundle.clause_ids  # 제출서류 표
    assert set(bundle.clause_ids) <= bundle.evidence_ids
    assert bundle.chars < 16000


def test_actions_bundle_skips_contract_date_wording(make_clause, make_document) -> None:
    """주택 소유 판정의 "공급계약체결일"은 할 일이 아니다."""
    clause = make_clause(
        "C-a-0001", "부동산거래계약 신고서 상의 공급계약체결일 " + "가" * 400, ["■ 범위"]
    )

    bundles = build_bundles(make_document([clause]))

    assert ACTIONS_BUNDLE_ID not in {b.bundle_id for b in bundles}


def test_new_bundles_keep_selection_last(jeju_bundles) -> None:
    assert jeju_bundles[-1].bundle_id == SELECTION_BUNDLE_ID


def test_no_matching_clause_means_no_call(make_clause, make_document) -> None:
    bundles = build_bundles(make_document([make_clause("C-a-0001", "가" * 400, ["■ 임대조건"])]))
    ids = {b.bundle_id for b in bundles}

    assert DUPLICATE_BUNDLE_ID not in ids and ACTIONS_BUNDLE_ID not in ids


def test_prompts_fill_every_placeholder() -> None:
    assert "{code_values}" not in build_duplicate_system_prompt()
    assert "DOC_SUBMITTED ·" in build_duplicate_system_prompt()
    assert "{code_values}" not in build_notice_action_system_prompt()
    assert "HOUSE_SEARCH ·" in build_notice_action_system_prompt()


# 변환


def test_duplicate_converts_with_stable_key(jeju_bundles) -> None:
    bundle = _find(jeju_bundles, DUPLICATE_BUNDLE_ID)
    output = LLMDuplicateExtraction(duplicate_restrictions=[_restriction([QNA_RESTRICTION])])

    converted = convert_duplicate_extraction(output, bundle, notice_version_id=NV)
    item = converted.duplicate_restrictions[0]

    assert not converted.failures
    # 코드 순서가 달라도 같은 키다(스키마 예시 duplicate-restriction-m08.json과 같은 모양)
    assert item.natural_key == "DOC_SUBMITTED+RESERVE_HOLD|SAME_PRODUCT"
    assert item.target == "SELF" and item.source_conflict is False
    assert [e.event for e in item.release_events] == ["WINNER_ANNOUNCE", "CONTRACT"]
    assert item.same_type_product_keys is None  # LLM이 상품 키를 모른다


def test_duplicate_release_code_must_be_in_codes(jeju_bundles) -> None:
    bundle = _find(jeju_bundles, DUPLICATE_BUNDLE_ID)
    bad = _restriction(
        [QNA_RESTRICTION],
        restriction_codes=["DOC_SUBMITTED"],
        release_events=[LLMReleaseEvent(restriction_code="MOVE_IN_CLEAR", event="CONTRACT")],
    )

    converted = convert_duplicate_extraction(
        LLMDuplicateExtraction(duplicate_restrictions=[bad]), bundle, notice_version_id=NV
    )

    assert not converted.duplicate_restrictions
    assert converted.failures[0].reason == FailureReason.SCHEMA_INVALID


def test_action_converts_and_keeps_track_label(jeju_bundles) -> None:
    bundle = _find(jeju_bundles, ACTIONS_BUNDLE_ID)
    evidence = [bundle.clause_ids[0]]
    output = LLMNoticeActionExtraction(
        notice_actions=[
            _action(evidence, apply_track_label="청년"),
            _action(evidence, apply_status=""),
        ]
    )

    converted = convert_notice_action_extraction(output, bundle, notice_version_id=NV)
    first, second = converted.notice_actions

    assert first.natural_key == "DOC_SUBMIT|서류제출대상자"
    assert first.source_order == 1 and second.source_order == 2
    assert second.apply_status == "신청자"  # 원문에 없으면
    assert converted.track_labels[first.notice_action_id] == "청년"


def test_objection_is_not_doc_submit(jeju_bundles) -> None:
    """부적격 소명은 전체 서류 제출이 아니다. 서류 목록이 잘못 이어지지 않게 OTHER로 둔다(전북)."""
    bundle = _find(jeju_bundles, ACTIONS_BUNDLE_ID)
    output = LLMNoticeActionExtraction(
        notice_actions=[
            _action(
                [bundle.clause_ids[0]], apply_status="소명대상자", source_label="서류제출 및 소명"
            )
        ]
    )

    action = convert_notice_action_extraction(output, bundle, notice_version_id=NV).notice_actions[
        0
    ]

    assert action.action_kind == "OTHER"
    assert action.natural_key == "OTHER|소명대상자"


def test_bad_action_kind_is_schema_invalid(jeju_bundles) -> None:
    bundle = _find(jeju_bundles, ACTIONS_BUNDLE_ID)
    output = LLMNoticeActionExtraction(
        notice_actions=[_action([bundle.clause_ids[0]], action_kind="DANCE")]
    )

    converted = convert_notice_action_extraction(output, bundle, notice_version_id=NV)

    assert not converted.notice_actions
    assert converted.failures[0].reason == FailureReason.SCHEMA_INVALID


# 호출·재추출


def test_duplicate_call_retries_once_and_keeps_good_output(jeju_bundles) -> None:
    bundle = _find(jeju_bundles, DUPLICATE_BUNDLE_ID)
    bad = LLMDuplicateExtraction(
        duplicate_restrictions=[_restriction([QNA_RESTRICTION], compare_basis="WRONG")]
    )
    good = LLMDuplicateExtraction(duplicate_restrictions=[_restriction([QNA_RESTRICTION])])
    llm = _FakeLLM(bad, good)

    result = extract_duplicate_restrictions(bundle, llm=llm, model="m", notice_version_id=NV)

    assert len(result.calls) == 2 and llm.formats == [LLMDuplicateExtraction] * 2
    assert result.duplicate_restrictions[0].validation_status == ValidationStatus.PASSED
    assert not result.failures


def test_partly_bad_evidence_stays_unresolved_with_reason(jeju_bundles) -> None:
    """근거 일부가 틀려도 행은 남기고 이유를 단다(스키마 결정 59)."""
    bundle = _find(jeju_bundles, ACTIONS_BUNDLE_ID)
    partly = [bundle.clause_ids[0], "C-b40127b8-9999"]
    output = LLMNoticeActionExtraction(notice_actions=[_action(partly)])
    llm = _FakeLLM(output, output)

    result = extract_notice_actions(bundle, llm=llm, model="m", notice_version_id=NV)
    action = result.notice_actions[0]

    assert len(result.calls) == 2
    assert action.validation_status == ValidationStatus.UNRESOLVED
    assert action.failure_reasons == [FailureReason.NO_EVIDENCE]


def test_actions_message_lists_tracks(jeju_bundles) -> None:
    bundle = _find(jeju_bundles, ACTIONS_BUNDLE_ID)
    llm = _FakeLLM(LLMNoticeActionExtraction(notice_actions=[]))

    extract_notice_actions(
        bundle, llm=llm, model="m", notice_version_id=NV, track_lines=["YOUTH|GENERAL: 청년"]
    )

    assert "YOUTH|GENERAL: 청년" in llm.contents[0]


def test_same_notice_once_converts(jeju_bundles) -> None:
    """860: 같은 공고 안 중복 신청 금지는 SAME_NOTICE_ONCE 한 행이다."""
    bundle = _find(jeju_bundles, DUPLICATE_BUNDLE_ID)
    once = _restriction(
        [bundle.clause_ids[0]],
        restriction_codes=["SAME_NOTICE_ONCE"],
        same_type_source_text="본 공고 모집대상 주택",
        release_events=[],
    )

    converted = convert_duplicate_extraction(
        LLMDuplicateExtraction(duplicate_restrictions=[once]), bundle, notice_version_id=NV
    )

    assert not converted.failures
    assert converted.duplicate_restrictions[0].natural_key == "SAME_NOTICE_ONCE|SAME_PRODUCT"


def test_in_notice_and_cross_notice_duplicates_reach_duplicate_bundle(
    make_clause, make_document
) -> None:
    """860: 「중복청약 부적격」, 「공고 2건 중 1건에 한해 신청」 조항도 중복 제한 묶음에 넣는다."""
    texts = (
        "1세대 1주택 기준, 1세대 2인 이상 청약 시 중복청약으로 모두 부적격 처리합니다.",
        "증평군 내 모집공고 2건 중 1건에 한해 신청할 수 있습니다.",
    )
    for text in texts:
        clause = make_clause("C-a-0001", text + "가" * 300, ["■ 신청자격"])
        bundles = build_bundles(make_document([clause]))

        assert "C-a-0001" in _find(bundles, DUPLICATE_BUNDLE_ID).clause_ids, text


def test_duplicate_word_in_definition_list_is_not_collected(make_clause, make_document) -> None:
    """860: 「주택소유여부, 중복청약 등의 검증대상」은 중복 제한 조항이 아니다."""
    text = "■ 무주택세대구성원은 주택소유여부, 중복청약 등의 검증대상 및 판단기준이 됩니다."
    clause = make_clause("C-a-0001", text + "가" * 300, ["■ 신청자격"])
    bundles = build_bundles(make_document([clause]))

    assert DUPLICATE_BUNDLE_ID not in {b.bundle_id for b in bundles}


def test_infant_priority_reaches_selection_bundle(make_clause, make_document) -> None:
    """860: 일반공급 안의 「30% 범위 내 우선배정」 조항을 선정방식 묶음에 넣는다."""
    texts = (
        "• 입주자모집공고일 현재 2세미만의 자녀(세대구성원)가 있는자(태아포함)를 대상으로"
        " 모집호수(공급형별)의 30퍼센트 범위 내 우선배정하고"
        " 우선배정 탈락시 잔여물량에 대해 재경쟁합니다.",
        "2세 미만 자녀가 있는 자에게 모집호수의 30% 범위 내 우선배정",
    )
    for text in texts:
        clause = make_clause("C-a-0001", text + "가" * 300, ["■ 유의사항"])
        bundles = build_bundles(make_document([clause]))

        assert "C-a-0001" in _find(bundles, SELECTION_BUNDLE_ID).clause_ids, text


def test_duplicate_prompt_extracts_same_notice_once() -> None:
    """860: 같은 공고 안 중복은 더 이상 「내지 않는다」가 아니다."""
    system = build_duplicate_system_prompt()

    assert "SAME_NOTICE_ONCE" in system
    assert "1세대 1주택 신청 원칙, 중복 신청하면 전부 무효" in system
    assert "공고 2건 중 1건" in system and "RESERVE_REPLACED" in system
    assert "같은 공고 안에서 두 번 신청하면 무효" not in system

"""공고 단위 마무리의 서류·전환 기준(286): 경로, 규칙 연결, 양식 연결, 합치기."""

from datetime import UTC, date, datetime

import pytest

from oinkoink_ai.extract.notice_prep import NoticePrep
from oinkoink_ai.extract.rules import DocExtraction
from oinkoink_ai.schema.codes import (
    ApplicantType,
    ApplyUnit,
    ClauseKind,
    DocStage,
    DocumentKind,
    FileFormat,
    LocatorKind,
    NoticeDateCertainty,
    RecruitUnitKind,
    SupplyClass,
    ValidationStatus,
)
from oinkoink_ai.schema.models import (
    ApplyTrack,
    Clause,
    ConversionRule,
    DocRequirement,
    Document,
    DuplicateRestriction,
    NoticeAction,
    RecruitGroup,
    RecruitUnit,
    ScheduleItem,
    SelectionMethod,
)
from oinkoink_ai.validate.notice_data import NoticeData
from oinkoink_ai.validate.notice_docs import finish_notice_docs

NV = "NV-SH1-1"
EVIDENCE = ["C-aaaaaaaa-0001"]


def _track(applicant: ApplicantType, label: str) -> ApplyTrack:
    return ApplyTrack(
        apply_track_id=f"AT-SH1-{applicant.value.lower()}",
        notice_version_id=NV,
        applicant_type=applicant,
        supply_class=SupplyClass.GENERAL,
        criteria_group="DEFAULT",
        apply_unit=ApplyUnit.HOUSE_TYPE,
        source_label=label,
        evidence_clause_ids=EVIDENCE,
        natural_key=f"{applicant.value}|GENERAL|DEFAULT",
    )


YOUTH = _track(ApplicantType.YOUTH, "청년")
ELDERLY = _track(ApplicantType.ELDERLY, "고령자")


def _prep(*tracks: ApplyTrack) -> NoticePrep:
    group = RecruitGroup(
        recruit_group_id="RG-SH1-1",
        notice_version_id=NV,
        name="전체",
        display_order=1,
        evidence_clause_ids=EVIDENCE,
        natural_key="전체",
    )
    return NoticePrep(
        notice_date=date(2026, 8, 28),
        notice_date_certainty=NoticeDateCertainty.CONFIRMED,
        notice_date_clause_ids=[],
        apply_tracks=list(tracks),
        recruit_groups=[group],
        recruit_units=[],
        track_words={t.apply_track_id: (t.source_label, "일반") for t in tracks},
    )


def _doc(doc_id: str = "DR-a-01", name: str = "주민등록등본", **changes) -> DocRequirement:
    values = dict(
        doc_requirement_id=doc_id,
        notice_version_id=NV,
        name=name,
        source_label=name,
        doc_stage="REVIEW",
        acquire_types=["EXTERNAL_ISSUE"],
        method="ENGINE",
        validation_status=ValidationStatus.PASSED,
        evidence_clause_ids=EVIDENCE,
        natural_key=f"{name}|SELF|REVIEW",
    )
    return DocRequirement(**(values | changes))


def _conversion(rule_id: str = "CV-a-01", **changes) -> ConversionRule:
    values = dict(
        conversion_rule_id=rule_id,
        notice_version_id=NV,
        applies_to={"kind": "NOTICE", "ref": NV},
        applies_if_key="ALL",
        direction="DEPOSIT_INCREASE",
        annual_rate=0.06,
        rounding="NOT_STATED",
        evidence_clause_ids=EVIDENCE,
        natural_key="NOTICE|DEPOSIT_INCREASE",
    )
    return ConversionRule(**(values | changes))


class _Rule:
    """연결에 쓰는 칸만 있는 규칙."""

    def __init__(
        self,
        rule_id: str,
        topic_code: str,
        apply_track_id: str | None = None,
        points_item: str | None = None,
    ):
        self.rule_id = rule_id
        self.topic_code = topic_code
        self.apply_track_id = apply_track_id
        self.points_item = points_item


def _form_document(label: str, document_id: str = "DOC-form000000000001") -> Document:
    return Document(
        document_id=document_id,
        notice_version_id=NV,
        document_kind=DocumentKind.FORM,
        file_format=FileFormat.HWP,
        source_label=label,
        source_url="https://example.test/form",
        s3_key="raw/form.hwp",
        content_hash="a" * 64,
        collected_at=datetime(2026, 8, 28, tzinfo=UTC),
    )


def _clause(clause_id: str, text: str, page: int = 11) -> Clause:
    return Clause(
        clause_id=clause_id,
        document_id="DOC-notice0000000001",
        locator_kind=LocatorKind.PDF_BLOCK,
        page_index=page,
        bbox=[0.1, 0.1, 0.9, 0.2],
        text=text,
        section_path=[],
        clause_kind=ClauseKind.GUIDE,
        topic="-",
        text_hash="b" * 64,
    )


def _finish(*extractions, rules=(), documents=(), clauses=(), prep=None, units=()) -> NoticeData:
    report = NoticeData(recruit_units=list(units))
    finish_notice_docs(
        extractions,
        report,
        rules=rules,
        documents=documents,
        clauses=clauses,
        prep=prep or _prep(YOUTH, ELDERLY),
    )
    return report


def test_track_label_is_matched_and_key_gets_track() -> None:
    doc = _doc()
    extraction = DocExtraction(
        "DOC-B01", doc_requirements=[doc], track_labels={doc.doc_requirement_id: "청년"}
    )

    finished = _finish(extraction).doc_requirements[0]

    assert finished.apply_track_id == YOUTH.apply_track_id
    assert finished.natural_key == f"주민등록등본|SELF|REVIEW|{YOUTH.natural_key}"


def test_unmatched_track_becomes_common_with_mark() -> None:
    doc = _doc()
    extraction = DocExtraction(
        "DOC-B01", doc_requirements=[doc], track_labels={doc.doc_requirement_id: "다자녀"}
    )

    report = _finish(extraction)

    assert report.doc_requirements[0].apply_track_id is None
    assert report.doc_requirements[0].natural_key.endswith("|COMMON")
    assert any("다자녀" in mark for mark in report.marks)


def test_supports_topics_resolve_to_rules_on_same_track() -> None:
    doc = _doc()
    extraction = DocExtraction(
        "DOC-B01",
        doc_requirements=[doc],
        track_labels={doc.doc_requirement_id: "청년"},
        supports_topics={doc.doc_requirement_id: ["INCOME", "ASSET"]},
    )
    rules = [
        _Rule("R-1", "INCOME", YOUTH.apply_track_id),
        _Rule("R-2", "INCOME", ELDERLY.apply_track_id),
        _Rule("R-3", "INCOME"),
    ]

    report = _finish(extraction, rules=rules)

    assert report.doc_requirements[0].supports_rule_ids == ["R-1", "R-3"]
    assert any("ASSET" in mark for mark in report.marks)


def test_supports_topics_match_points_rules_without_changing_condition() -> None:
    """398: 단계와 POINTS_를 빼고 비교한다. 연결은 서류 조건을 바꾸지 않는다(전원 제출 등본)."""
    doc = _doc()
    extraction = DocExtraction(
        "DOC-B01",
        doc_requirements=[doc],
        supports_topics={doc.doc_requirement_id: ["RESIDENCE", "POINTS_NEWLYWED"]},
    )
    rules = [
        _Rule("R-1", "POINTS_RESIDENCE_1", points_item="POINTS_RESIDENCE"),
        _Rule("R-2", "POINTS_RESIDENCE_2", points_item="POINTS_RESIDENCE"),
        _Rule("R-3", "POINTS_NEWLYWED", points_item="POINTS_NEWLYWED"),
        _Rule("R-4", "POINTS_RESIDENCE_STUDENT", points_item="POINTS_RESIDENCE_STUDENT"),
    ]

    [saved] = _finish(extraction, rules=rules).doc_requirements

    assert saved.supports_rule_ids == ["R-1", "R-2", "R-3"]
    assert saved.condition is None and saved.method == "ENGINE"


def _points_condition(*codes: str) -> dict:
    conditions = [
        {"cmp": "==", "left": {"points_selected": code}, "right": {"const": True}} for code in codes
    ]
    return conditions[0] if len(conditions) == 1 else {"any": conditions}


@pytest.mark.parametrize("codes", [("POINTS_A",), ("POINTS_A", "POINTS_B")])
def test_points_condition_with_known_codes_is_kept(codes: tuple[str, ...]) -> None:
    doc = _doc(condition=_points_condition(*codes))
    rules = [
        _Rule("R-1", "POINTS_A", points_item="POINTS_A"),
        _Rule("R-2", "POINTS_B", points_item="POINTS_B"),
    ]

    [saved] = _finish(
        DocExtraction("DOC-B01", doc_requirements=[doc]), rules=rules
    ).doc_requirements

    assert saved.method == "ENGINE" and saved.condition == doc.condition


@pytest.mark.parametrize("codes", [("POINTS_X",), ("POINTS_A", "POINTS_X")])
def test_points_condition_with_unknown_code_is_unsupported(codes: tuple[str, ...]) -> None:
    """398: 그대로 두면 엔진이 항목 없음을 해당 없음으로 읽어 서류를 불필요로 답한다."""
    doc = _doc(condition=_points_condition(*codes))
    rules = [_Rule("R-1", "POINTS_A", points_item="POINTS_A")]

    report = _finish(DocExtraction("DOC-B01", doc_requirements=[doc]), rules=rules)

    [saved] = report.doc_requirements
    assert saved.method == "UNSUPPORTED" and saved.condition is None
    assert saved.reason_text == doc.source_label
    assert any("POINTS_X" in mark for mark in report.marks)


def test_common_doc_supports_rules_of_every_track() -> None:
    doc = _doc()
    extraction = DocExtraction(
        "DOC-B01", doc_requirements=[doc], supports_topics={doc.doc_requirement_id: ["INCOME"]}
    )
    rules = [
        _Rule("R-1", "INCOME", YOUTH.apply_track_id),
        _Rule("R-2", "INCOME", ELDERLY.apply_track_id),
    ]

    assert _finish(extraction, rules=rules).doc_requirements[0].supports_rule_ids == ["R-1", "R-2"]


def test_no_topics_leaves_supports_empty() -> None:
    extraction = DocExtraction("DOC-B01", doc_requirements=[_doc()])
    assert _finish(extraction).doc_requirements[0].supports_rule_ids is None


def _form_doc(**changes) -> DocRequirement:
    return _doc(name="개인정보 동의서", acquire_types=["POST_FORM"], **changes)


def test_form_ref_finds_single_attached_form() -> None:
    extraction = DocExtraction("DOC-B01", doc_requirements=[_form_doc()])
    documents = [_form_document("[서식1] 개인정보 동의서.hwp")]

    finished = _finish(extraction, documents=documents).doc_requirements[0]

    assert finished.form_ref.document_id == documents[0].document_id
    assert finished.form_ref.page_from is None


def test_form_ref_skips_ambiguous_attached_forms() -> None:
    extraction = DocExtraction("DOC-B01", doc_requirements=[_form_doc()])
    documents = [
        _form_document("개인정보 동의서(본인).hwp", "DOC-form000000000001"),
        _form_document("개인정보 동의서(세대원).hwp", "DOC-form000000000002"),
    ]

    assert _finish(extraction, documents=documents).doc_requirements[0].form_ref is None


def test_form_ref_finds_notice_form_clause_with_human_page() -> None:
    doc = _form_doc()
    extraction = DocExtraction(
        "DOC-B01", doc_requirements=[doc], form_labels={doc.doc_requirement_id: "[별지 제1호]"}
    )
    clauses = [
        _clause("C-aaaaaaaa-0100", "[별지 제1호] 개인정보 수집 이용 동의서"),
        _clause("C-aaaaaaaa-0101", "[별지 제2호] 자산 보유 사실 확인서"),
    ]

    finished = _finish(extraction, clauses=clauses).doc_requirements[0]

    assert finished.form_ref.document_id == "DOC-notice0000000001"
    assert (finished.form_ref.page_from, finished.form_ref.page_to) == (12, None)


def test_form_ref_ignores_note_after_title() -> None:
    extraction = DocExtraction(
        "DOC-B01",
        doc_requirements=[_doc(name="개인정보 수집·이용 동의서", acquire_types=["NOTICE_FORM"])],
    )
    clauses = [_clause("C-aaaaaaaa-0100", "개인정보 수집･이용 동의서 (임대주택 입주신청자용)")]

    assert _finish(extraction, clauses=clauses).doc_requirements[0].form_ref is not None


def test_form_ref_finds_title_line_and_ignores_middle_dot() -> None:
    """공고문 양식 제목에는 "서식"이 없고, 가운뎃점 글자가 표와 다르다(제주 -0148)."""
    extraction = DocExtraction(
        "DOC-B01",
        doc_requirements=[_doc(name="개인정보 수집·이용 동의서", acquire_types=["POST_FORM"])],
    )
    clauses = [_clause("C-aaaaaaaa-0100", "공공임대주택 청약을 위한 개인정보 수집･이용 동의서")]

    finished = _finish(extraction, clauses=clauses).doc_requirements[0]

    assert finished.form_ref.page_from == 12


def test_form_ref_finds_table_title_cell() -> None:
    extraction = DocExtraction(
        "DOC-B01",
        doc_requirements=[_doc(name="자산 보유사실 확인서", acquire_types=["NOTICE_FORM"])],
    )
    clauses = [
        _clause("C-aaaaaaaa-0100", "| 자산 보유 사실 확인서 | 자산 보유 사실 확인서 |\n| --- |")
    ]

    assert _finish(extraction, clauses=clauses).doc_requirements[0].form_ref is not None


def test_form_ref_tries_source_label_before_short_name() -> None:
    extraction = DocExtraction(
        "DOC-B01",
        doc_requirements=[
            _doc(
                name="금융정보 등 제공 동의서",
                source_label="금융정보 등 (금융·신용·보험정보) 제공 동의서",
                acquire_types=["NOTICE_FORM"],
            )
        ],
    )
    clauses = [_clause("C-aaaaaaaa-0100", "금융정보 등(금융·신용·보험정보) 제공 동의서")]

    assert _finish(extraction, clauses=clauses).doc_requirements[0].form_ref is not None


def test_form_ref_only_for_form_acquired_docs() -> None:
    extraction = DocExtraction("DOC-B01", doc_requirements=[_doc(name="개인정보 동의서")])
    documents = [_form_document("개인정보 동의서.hwp")]

    assert _finish(extraction, documents=documents).doc_requirements[0].form_ref is None


def test_form_ref_ignores_plain_mention_of_name() -> None:
    extraction = DocExtraction("DOC-B01", doc_requirements=[_form_doc()])
    clauses = [_clause("C-aaaaaaaa-0100", "개인정보 동의서를 내지 않으면 안내합니다.")]

    assert _finish(extraction, clauses=clauses).doc_requirements[0].form_ref is None


def test_same_doc_from_two_bundles_merges_evidence() -> None:
    first = DocExtraction("DOC-B01", doc_requirements=[_doc("DR-a-01")])
    second = DocExtraction(
        "DOC-B02", doc_requirements=[_doc("DR-b-01", evidence_clause_ids=["C-aaaaaaaa-0002"])]
    )

    finished = _finish(first, second).doc_requirements

    assert len(finished) == 1
    assert finished[0].evidence_clause_ids == ["C-aaaaaaaa-0001", "C-aaaaaaaa-0002"]


def test_same_key_with_different_content_gets_hash() -> None:
    first = DocExtraction("DOC-B01", doc_requirements=[_doc("DR-a-01", issuer="주민센터")])
    second = DocExtraction("DOC-B02", doc_requirements=[_doc("DR-b-01", issuer="구청")])

    finished = _finish(first, second).doc_requirements

    assert len(finished) == 2 and len({d.natural_key for d in finished}) == 2


def test_conversion_rules_merge_and_resolve_unit() -> None:
    unit = RecruitUnit(
        recruit_unit_id="RU-SH1-1",
        notice_version_id=NV,
        recruit_group_id="RG-SH1-1",
        unit_kind=RecruitUnitKind.COMPLEX,
        name="강동리엔파크 11단지",
        criteria_group="DEFAULT",
        evidence_clause_ids=EVIDENCE,
        natural_key="강동리엔파크 11단지|-",
    )
    to_unit = _conversion(
        "CV-a-02",
        applies_to={"kind": "RECRUIT_UNIT", "ref": "강동리엔파크 11단지"},
        natural_key="RECRUIT_UNIT|강동리엔파크 11단지|DEPOSIT_INCREASE",
    )
    lost = _conversion(
        "CV-a-03",
        applies_to={"kind": "RECRUIT_UNIT", "ref": "없는 단지"},
        natural_key="RECRUIT_UNIT|없는 단지|DEPOSIT_INCREASE",
    )
    extraction = DocExtraction(
        "CONVERSION",
        conversion_rules=[_conversion(), to_unit, lost],
        unit_refs={"CV-a-02": "강동리엔파크 11단지", "CV-a-03": "없는 단지"},
    )

    report = _finish(extraction, units=[unit])

    assert [r.conversion_rule_id for r in report.conversion_rules] == ["CV-a-01", "CV-a-02"]
    assert report.conversion_rules[1].applies_to.ref == unit.recruit_unit_id
    assert any("없는 단지" in mark for mark in report.marks)


def test_nothing_extracted_leaves_lists_empty() -> None:
    report = _finish()
    assert report.doc_requirements == [] and report.conversion_rules == []
    assert report.duplicate_restrictions == [] and report.notice_actions == []


# ⑦ 중복 제한·공고 행동


def _duplicate(item_id: str = "DX-a-01", **changes) -> DuplicateRestriction:
    values = dict(
        duplicate_restriction_id=item_id,
        notice_version_id=NV,
        restriction_codes=["DOC_SUBMITTED"],
        compare_basis="SAME_PRODUCT",
        target="SELF",
        source_conflict=False,
        validation_status=ValidationStatus.PASSED,
        evidence_clause_ids=EVIDENCE,
        natural_key="DOC_SUBMITTED|SAME_PRODUCT",
    )
    return DuplicateRestriction(**(values | changes))


def _action(item_id: str = "NA-a-01", kind: str = "DOC_SUBMIT", **changes) -> NoticeAction:
    values = dict(
        notice_action_id=item_id,
        notice_version_id=NV,
        action_kind=kind,
        apply_status="서류제출 대상자",
        source_label="서류 제출",
        source_order=1,
        validation_status=ValidationStatus.PASSED,
        evidence_clause_ids=EVIDENCE,
        natural_key=f"{kind}|서류제출대상자",
    )
    return NoticeAction(**(values | changes))


def _schedule(item_id: str, event: str, track_id: str | None = None) -> ScheduleItem:
    return ScheduleItem(
        schedule_item_id=item_id,
        notice_version_id=NV,
        event=event,
        apply_track_id=track_id,
        applies_if_key="ALL",
        date_status="FIXED",
        starts_at=date(2026, 9, 1),
        source_label=event,
        source_order=1,
        evidence_clause_ids=EVIDENCE,
        natural_key=f"{event}|ALL|{item_id}",
    )


def _method(method_id: str) -> SelectionMethod:
    return SelectionMethod(
        selection_method_id=method_id,
        apply_track_id=YOUTH.apply_track_id,
        steps=["LOTTERY"],
        evidence_clause_ids=EVIDENCE,
    )


def _finish_with(*extractions, schedules=(), methods=(), docs=()) -> NoticeData:
    report = NoticeData(schedule_items=list(schedules), selection_methods=list(methods))
    all_docs = [DocExtraction("DOC-B01", doc_requirements=list(docs))] if docs else []
    finish_notice_docs(
        [*all_docs, *extractions],
        report,
        rules=(),
        documents=(),
        clauses=(),
        prep=_prep(YOUTH, ELDERLY),
    )
    return report


def test_same_duplicate_merges_evidence_without_conflict() -> None:
    first = DocExtraction("DUPLICATE", duplicate_restrictions=[_duplicate("DX-a-01")])
    second = DocExtraction(
        "DUPLICATE",
        duplicate_restrictions=[_duplicate("DX-a-02", evidence_clause_ids=["C-aaaaaaaa-0002"])],
    )

    [item] = _finish_with(first, second).duplicate_restrictions

    assert item.evidence_clause_ids == ["C-aaaaaaaa-0001", "C-aaaaaaaa-0002"]
    assert item.source_conflict is False


def test_scope_wording_conflict_is_one_row_with_first_text() -> None:
    """제주: 공고문과 Q&A가 같은 제한의 비교 범위를 다르게 말한다."""
    extraction = DocExtraction(
        "DUPLICATE",
        duplicate_restrictions=[
            _duplicate("DX-a-01", same_type_source_text="청년, 신혼·신생아, 든든전세"),
            _duplicate(
                "DX-a-02",
                same_type_source_text="동일유형(청년)",
                evidence_clause_ids=["C-aaaaaaaa-0002"],
            ),
        ],
    )

    report = _finish_with(extraction)
    [item] = report.duplicate_restrictions

    assert item.same_type_source_text == "청년, 신혼·신생아, 든든전세"
    assert item.source_conflict is True
    assert item.evidence_clause_ids == ["C-aaaaaaaa-0001", "C-aaaaaaaa-0002"]
    assert any("비교 범위" in mark for mark in report.marks)


def test_same_scope_with_spacing_difference_is_no_conflict() -> None:
    extraction = DocExtraction(
        "DUPLICATE",
        duplicate_restrictions=[
            _duplicate("DX-a-01", same_type_source_text="동일 유형 타 공고"),
            _duplicate("DX-a-02", same_type_source_text="동일유형 타공고"),
        ],
    )

    [item] = _finish_with(extraction).duplicate_restrictions

    assert item.source_conflict is False


def test_other_field_difference_keeps_two_rows_with_conflict() -> None:
    extraction = DocExtraction(
        "DUPLICATE",
        duplicate_restrictions=[
            _duplicate("DX-a-01", region_scope="시·군·구"),
            _duplicate("DX-a-02", region_scope="시·도"),
        ],
    )

    items = _finish_with(extraction).duplicate_restrictions

    assert len(items) == 2 and all(i.source_conflict for i in items)
    assert len({i.natural_key for i in items}) == 2


def test_reserve_hold_links_only_single_selection_method() -> None:
    hold = _duplicate(restriction_codes=["RESERVE_HOLD"], natural_key="RESERVE_HOLD|SAME_PRODUCT")
    extraction = DocExtraction("DUPLICATE", duplicate_restrictions=[hold])

    one = _finish_with(extraction, methods=[_method("SM-1")])
    two = _finish_with(extraction, methods=[_method("SM-1"), _method("SM-2")])

    assert one.duplicate_restrictions[0].waitlist_selection_method_id == "SM-1"
    assert two.duplicate_restrictions[0].waitlist_selection_method_id is None
    assert any("선정방식" in mark for mark in two.marks)


def test_other_codes_do_not_link_selection_method() -> None:
    extraction = DocExtraction("DUPLICATE", duplicate_restrictions=[_duplicate()])
    report = _finish_with(extraction, methods=[_method("SM-1")])

    assert report.duplicate_restrictions[0].waitlist_selection_method_id is None


def test_action_links_single_deadline_and_key_gets_track() -> None:
    action = _action()
    extraction = DocExtraction(
        "ACTIONS", notice_actions=[action], track_labels={action.notice_action_id: "청년"}
    )
    schedules = [
        _schedule("SI-1", "DOC_SUBMIT", YOUTH.apply_track_id),
        _schedule("SI-2", "DOC_SUBMIT", ELDERLY.apply_track_id),
        _schedule("SI-3", "CONTRACT"),
    ]

    [item] = _finish_with(extraction, schedules=schedules).notice_actions

    assert item.deadline_schedule_item_id == "SI-1"  # 다른 경로 일정은 후보가 아니다
    assert item.apply_track_id == YOUTH.apply_track_id
    assert item.natural_key == f"DOC_SUBMIT|서류제출대상자|{YOUTH.natural_key}"


def test_action_leaves_deadline_empty_when_ambiguous_or_missing() -> None:
    extraction = DocExtraction("ACTIONS", notice_actions=[_action()])
    many = [
        _schedule("SI-1", "DOC_SUBMIT"),
        _schedule("SI-2", "DOC_SUBMIT").model_copy(update={"starts_at": date(2026, 9, 8)}),
    ]

    ambiguous = _finish_with(extraction, schedules=many)
    missing = _finish_with(extraction, schedules=[_schedule("SI-3", "CONTRACT")])

    assert ambiguous.notice_actions[0].deadline_schedule_item_id is None
    assert missing.notice_actions[0].deadline_schedule_item_id is None
    assert any("일정 2개" in mark for mark in ambiguous.marks)


def test_action_without_event_code_has_no_deadline_mark() -> None:
    action = _action(kind="HOUSE_SELECT")
    report = _finish_with(DocExtraction("ACTIONS", notice_actions=[action]))

    assert report.notice_actions[0].deadline_schedule_item_id is None
    assert not report.marks


def test_doc_submit_action_prefers_review_docs() -> None:
    review = _doc("DR-a-01", name="등본")
    apply_doc = _doc("DR-a-02", name="신청서", doc_stage="APPLY", natural_key="신청서|SELF|APPLY")
    extraction = DocExtraction("ACTIONS", notice_actions=[_action()])

    report = _finish_with(extraction, docs=[review, apply_doc])

    assert report.notice_actions[0].doc_requirement_ids == ["DR-a-01"]


def test_doc_submit_action_falls_back_to_apply_docs() -> None:
    apply_doc = _doc("DR-a-02", name="신청서", doc_stage="APPLY", natural_key="신청서|SELF|APPLY")
    extraction = DocExtraction("ACTIONS", notice_actions=[_action()])

    report = _finish_with(extraction, docs=[apply_doc])

    assert report.notice_actions[0].doc_requirement_ids == ["DR-a-02"]


def test_contract_action_takes_contract_docs_only() -> None:
    review = _doc("DR-a-01", name="등본")
    contract = _doc("DR-a-02", name="도장", doc_stage="CONTRACT", natural_key="도장|SELF|CONTRACT")
    action = _action(kind="CONTRACT_NOTICE")
    extraction = DocExtraction("ACTIONS", notice_actions=[action])

    report = _finish_with(extraction, docs=[review, contract])

    assert report.notice_actions[0].doc_requirement_ids == ["DR-a-02"]


def test_actions_are_merged_and_renumbered() -> None:
    first = _action("NA-a-01", kind="HOUSE_SELECT", source_order=1)
    same = _action(
        "NA-a-02", kind="HOUSE_SELECT", source_order=2, evidence_clause_ids=["C-aaaaaaaa-0002"]
    )
    other = _action("NA-a-03", kind="HOUSE_SEARCH", source_order=3)
    extraction = DocExtraction("ACTIONS", notice_actions=[first, same, other])

    items = _finish_with(extraction).notice_actions

    assert [i.source_order for i in items] == [1, 2]
    assert items[0].evidence_clause_ids == ["C-aaaaaaaa-0001", "C-aaaaaaaa-0002"]


def test_action_links_deadline_when_candidates_share_dates() -> None:
    extraction = DocExtraction("ACTIONS", notice_actions=[_action()])
    same = [_schedule("SI-1", "DOC_SUBMIT"), _schedule("SI-2", "DOC_SUBMIT")]
    same[1] = same[1].model_copy(update={"applies_if_key": "CHANNEL=POSTAL"})

    report = _finish_with(extraction, schedules=same)

    assert same[0].starts_at == same[1].starts_at
    assert report.notice_actions[0].deadline_schedule_item_id == "SI-1"


def test_doc_submit_of_applicant_uses_apply_schedule() -> None:
    """김제·익산은 현장접수 때 서류를 함께 내서 따로 서류제출 일정이 없다."""
    applicant = DocExtraction("ACTIONS", notice_actions=[_action(apply_status="신청자")])
    target = DocExtraction("ACTIONS", notice_actions=[_action()])
    schedules = [_schedule("SI-1", "APPLY")]

    assert (
        _finish_with(applicant, schedules=schedules).notice_actions[0].deadline_schedule_item_id
        == "SI-1"
    )
    assert (
        _finish_with(target, schedules=schedules).notice_actions[0].deadline_schedule_item_id
        is None
    )


def _path_clause(clause_id: str, path: list[str]) -> Clause:
    return _clause(clause_id, "서류 표").model_copy(update={"section_path": path})


def _finish_docs(docs, schedules=(), clauses=()) -> NoticeData:
    report = NoticeData(schedule_items=list(schedules))
    finish_notice_docs(
        [DocExtraction("DOC-B01", doc_requirements=list(docs))],
        report,
        rules=(),
        documents=(),
        clauses=clauses,
        prep=_prep(YOUTH, ELDERLY),
    )
    return report


def _apply_doc(doc_id: str, name: str, evidence: list[str]) -> DocRequirement:
    return _doc(
        doc_id,
        name=name,
        doc_stage="APPLY",
        natural_key=f"{name}|SELF|APPLY",
        evidence_clause_ids=evidence,
    )


def test_apply_docs_move_to_review_when_doc_targets_are_announced() -> None:
    """652 LH 국민임대: 서류 표가 「모든 신청자」라 APPLY로 나왔다.

    인터넷 신청자는 서류제출 대상자로 뽑힌 뒤 낸다. 현장 방문 절 서류는 신청할 때 지참한다.
    """
    basic = _path_clause("C-aaaaaaaa-0011", ["9. 제출서류", "■ 기본서류"])
    onsite = _path_clause(
        "C-aaaaaaaa-0012", ["9. 제출서류", "■ 현장방문 신청시 본인 또는 대리인 구비(제출)서류"]
    )
    docs = [
        _apply_doc("DR-a-01", "주민등록등본", [basic.clause_id]),
        _apply_doc("DR-a-02", "신분증", [onsite.clause_id]),
    ]
    schedule = _schedule("SI-a-01", "DOC_TARGET_ANNOUNCE")

    report = _finish_docs(docs, [schedule], [basic, onsite])

    stages = {d.name: (d.doc_stage, d.natural_key) for d in report.doc_requirements}
    assert stages == {
        "주민등록등본": (DocStage.REVIEW, "주민등록등본|SELF|REVIEW|COMMON"),
        "신분증": (DocStage.APPLY, "신분증|SELF|APPLY|COMMON"),
    }
    assert any("REVIEW로" in mark for mark in report.marks)


def test_docs_with_apply_timing_stay_or_become_apply() -> None:
    """864 LH 국민임대 「■ 기본서류」: 「(제출시점) 청약신청 시 제출」 행은 서류제출 대상자 발표가
    있어도 신청 단계다. LLM이 REVIEW로 냈어도 APPLY로 바꾼다. 「신청 시 제출서류」 절도 같다."""
    path = ["9. 제출서류", "■ 기본서류"]
    timed = _clause(
        "C-aaaaaaaa-0011",
        "구비서류: 국민임대주택 공급신청서 | 제출대상 및 유의사항: • (제출대상) 현장방문 신청자"
        " • (제출시점) 청약신청 시 제출",
    ).model_copy(update={"section_path": path})
    titled = _path_clause("C-aaaaaaaa-0012", ["5. 신청서류", "■ 신청시 제출서류"])
    mixed = _clause(
        "C-aaaaaaaa-0013",
        "제출서류: 주민등록표등본 | 비 고: • 현장 신청자는 현장 신청 시 제출 필요",
    ).model_copy(update={"section_path": path})
    docs = [
        _apply_doc("DR-a-01", "국민임대주택 공급신청서", [timed.clause_id]),
        _doc("DR-a-02", "영구임대주택 공급신청서", evidence_clause_ids=[titled.clause_id]),
        _apply_doc("DR-a-03", "주민등록등본", [mixed.clause_id]),
    ]
    schedule = _schedule("SI-a-01", "DOC_TARGET_ANNOUNCE")

    report = _finish_docs(docs, [schedule], [timed, titled, mixed])

    stages = {d.name: (d.doc_stage, d.natural_key) for d in report.doc_requirements}
    assert stages == {
        "국민임대주택 공급신청서": (DocStage.APPLY, "국민임대주택 공급신청서|SELF|APPLY|COMMON"),
        "영구임대주택 공급신청서": (DocStage.APPLY, "영구임대주택 공급신청서|SELF|APPLY|COMMON"),
        "주민등록등본": (DocStage.REVIEW, "주민등록등본|SELF|REVIEW|COMMON"),
    }


def test_header_timing_and_empty_apply_section_are_not_apply_timed() -> None:
    """877: 표 머리 칸으로 붙은 시점 표기(「…청약신청 시 제출: 값」, 21094-2)와 「신청 시 제출
    서류 : 없음」 절(282-LH02)은 신청 시점 표기로 보지 않는다. 서류제출 대상자 발표대로 REVIEW다."""
    header = _clause(
        "C-aaaaaaaa-0011",
        "공 통 | 국민임대주택 공급신청서: 금융정보 등 제공 동의서 | • (제출대상) 현장방문 신청자"
        " • (제출시점) 청약신청 시 제출: • (제출대상) 모든 신청자",
    ).model_copy(update={"section_path": ["9. 제출서류", "■ 기본서류"]})
    empty = _path_clause("C-aaaaaaaa-0012", ["7. 제출서류", "■ 신청 시 제출 서류 : 없음"])
    docs = [
        _doc("DR-a-01", "금융정보 등 제공 동의서", evidence_clause_ids=[header.clause_id]),
        _doc("DR-a-02", "주민등록표등본", evidence_clause_ids=[empty.clause_id]),
    ]
    schedule = _schedule("SI-a-01", "DOC_TARGET_ANNOUNCE")

    report = _finish_docs(docs, [schedule], [header, empty])

    assert {d.name: d.doc_stage for d in report.doc_requirements} == {
        "금융정보 등 제공 동의서": DocStage.REVIEW,
        "주민등록표등본": DocStage.REVIEW,
    }


def test_apply_docs_stay_without_doc_target_announce() -> None:
    """영구임대처럼 신청할 때 서류를 내는 공고(서류제출 대상자 발표 없음)는 그대로다."""
    basic = _path_clause("C-aaaaaaaa-0011", ["6. 신청서류"])
    docs = [_apply_doc("DR-a-01", "주민등록등본", [basic.clause_id])]

    report = _finish_docs(docs, [_schedule("SI-a-01", "WINNER_ANNOUNCE")], [basic])

    assert report.doc_requirements[0].doc_stage == DocStage.APPLY

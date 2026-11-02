"""공고 단위 마무리의 서류·전환 기준(286): 경로, 규칙 연결, 양식 연결, 합치기."""

from datetime import UTC, date, datetime

from oinkoink_ai.extract.notice_prep import NoticePrep
from oinkoink_ai.extract.rules import DocExtraction
from oinkoink_ai.schema.codes import (
    ApplicantType,
    ApplyUnit,
    ClauseKind,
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
    RecruitGroup,
    RecruitUnit,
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

    def __init__(self, rule_id: str, topic_code: str, apply_track_id: str | None = None):
        self.rule_id = rule_id
        self.topic_code = topic_code
        self.apply_track_id = apply_track_id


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

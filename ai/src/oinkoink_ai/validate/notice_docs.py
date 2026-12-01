"""공고 단위 마무리(P6b)의 서류·전환 기준·중복 제한·공고 행동 부분(286). LLM을 다시 부르지 않는다.

입력은 서류 절·전환 기준·중복 제한·공고 행동 묶음의 추출 결과와 P6b를 마친 규칙·모집단위·일정이다.
- 경로: 표기를 P2c 경로로 맞춘다. 못 맞추면 경로 없이(공고 공통) 둔다.
- `supports_rule_ids`: LLM은 다른 호출의 규칙 id를 모르므로 topic_code를 내고, 같은 경로(또는 공통)
  규칙 중 같은 topic_code의 id로 푼다. 점수 단계와 `POINTS_`는 빼고 비교한다(가점 규칙, 398).
  못 찾으면 비우고 기록한다. 이 연결은 서류의 조건을 바꾸지 않는다.
- 단계: 서류제출 대상자 발표 일정이 있으면 APPLY 서류를 REVIEW로 옮긴다. 현장·방문·대리 절의
  지참 서류는 둔다(652).
- 조건의 `points_selected` 코드가 이 공고 규칙의 배점 항목에 없으면 UNSUPPORTED로 내리고 기록한다.
  두면 엔진이 항목 없음을 해당 없음으로 읽어 서류를 불필요로 답한다(398).
- ⑥ `form_ref`: 양식 문서 이름이나 공고문 양식의 제목 줄이 서류명으로 끝나고(또는 서식 조항
  머리에 양식 표기가 나오고), 후보가 하나일 때만 잇는다. 틀린 양식보다 없는 게 낫다.
- natural_key: 서류명|대상자|단계에 경로 키를 붙인다. 같은 키의 같은 내용은 합치고(근거 합침),
  내용이 다르면 뒤의 것에 내용 해시를 붙인다(`notice_data`와 같다).
- 전환 기준: 모집단위 이름을 id로 맞춘다. 못 맞추면 버린다(다른 주택에 적용되면 안 된다).
- ⑦ 중복 제한: 같은 키는 합친다. 비교 범위 문구만 다르면 앞의 문구로 합치고 `source_conflict`를
  켠다. 다른 칸이 다르면 해시를 붙이고 켠다. 예비 지위 제한은 선정방식이 하나일 때만 잇는다.
- ⑦ 공고 행동: 기한은 행동 종류에 맞는 일정이 하나일 때만 잇고, 서류 제출·계약 행동에는 단계와
  경로가 맞는 서류를 잇는다. 후보가 없거나 여럿이면 비우고 기록한다(날짜를 새로 뽑지 않는다).
모든 판단은 `marks`에 남아 처리 기록(report.json)에 들어간다.
"""

from __future__ import annotations

import re
from collections import Counter
from collections.abc import Sequence
from typing import Any

from oinkoink_ai.extract.notice_prep import NoticePrep
from oinkoink_ai.extract.rules import DocExtraction
from oinkoink_ai.schema.codes import (
    AcquireType,
    ConversionTargetKind,
    DocStage,
    DocumentKind,
    JudgmentMethod,
    NoticeActionKind,
    RestrictionCode,
    ScheduleEvent,
)
from oinkoink_ai.schema.models import (
    Clause,
    ConversionRule,
    DocRequirement,
    Document,
    DuplicateRestriction,
    FormRef,
    NoticeAction,
    RecruitUnit,
    Rule,
    ScheduleItem,
)
from oinkoink_ai.validate.notice_data import NoticeData, _Finisher, _merge_same_keys
from oinkoink_ai.validate.notice_finish import COMMON

_FORM_ACQUIRE = (AcquireType.NOTICE_FORM, AcquireType.POST_FORM)
# 행동 종류 → 기한으로 잇는 일정. 여기 없는 종류(주택 선택·권리분석 등)는 일정 코드가 없다
_ACTION_EVENTS = {
    NoticeActionKind.DOC_SUBMIT: ScheduleEvent.DOC_SUBMIT,
    NoticeActionKind.CONTRACT_NOTICE: ScheduleEvent.CONTRACT,
    NoticeActionKind.HOUSE_SEARCH: ScheduleEvent.HOUSE_SEARCH_DEADLINE,
    NoticeActionKind.MOVE_IN_WAIT_NOTICE: ScheduleEvent.MOVE_IN,
}
_APPLICANT = "신청자"  # LLM 공고 행동의 apply_status 기본값
# 행동 종류 → 그 행동에서 내는 서류 단계(앞의 것이 있으면 그 단계만)
_ACTION_STAGES = {
    NoticeActionKind.DOC_SUBMIT: (DocStage.REVIEW, DocStage.APPLY),
    NoticeActionKind.CONTRACT_NOTICE: (DocStage.CONTRACT,),
}
_KEY_HASH = re.compile(r"\|[0-9a-f]{8}$")
_POINTS_STEP = re.compile(r"_\d+$")
_FORM_HEAD = re.compile(r"서식|양식|\[?\s*별지")
_HEAD_CHARS = 120  # 서식 조항 머리로 보는 글자 수
_TITLE_MAX_CHARS = 60  # 양식 제목 줄로 보는 글자 수
_MIN_NAME_CHARS = 3  # 이보다 짧은 이름은 잇는 데 쓰지 않는다
_EXTENSION = re.compile(r"\.[A-Za-z0-9]{2,5}$")
_TITLE_END = re.compile(r"\n|\|")
_TITLE_NOTE = re.compile(r"\s*\([^)]*\)\s*$")  # "동의서 (임대주택 입주신청자용/자격검증용)"
# 이름을 비교할 때 지우는 글자(가운뎃점이 "·"·"･"·"ㆍ"·"‧"로 갈린다)
_NAME_NOISE = re.compile(r"[\s·･ㆍ‧・]")
_BLANK = re.compile(r"\s+")
# 현장 신청자가 신청할 때 지참하는 서류 절(652)
# 「■ 현장방문 신청시 본인 또는 대리인 구비(제출)서류」
_ONSITE_PATH = re.compile(r"현장|방문|대리")
# 서류를 신청할 때 낸다는 시점 표기(864). LH 국민임대 「■ 기본서류」 표의 「(제출시점) 청약신청 시
# 제출」. 「현장 신청자는 현장 신청 시 제출 필요」처럼 사람마다 시점이 다른 문장은 보지 않는다.
# 뒤에 「:」가 오면 첫 행(공급신청서) 비고가 표 머리 칸으로 다른 행에 붙은 것이라 보지 않는다
# (21094-2 「…청약신청 시 제출: • (제출대상) 모든 신청자」, 877)
_APPLY_TIMING = re.compile(
    r"제출\s*시점\s*\)?\s*[:：]?\s*(?:청약\s*)?(?:신청|접수)\s*시(?!\s*제출\s*[:：])"
)
# 신청할 때 내는 서류 절 제목(864): 「■ 신청시 제출서류」, 「신청 시 구비서류」.
# 「■ 신청 시 제출 서류 : 없음」(282-LH02)은 신청 때 내는 서류가 없다는 뜻이다(877)
_APPLY_PATH = re.compile(r"(?:신청|접수)\s*시\s*(?:제출|구비)\s*서류(?!\s*[:：]?\s*없음)")


def finish_notice_docs(
    extractions: Sequence[DocExtraction],
    report: NoticeData,
    *,
    rules: Sequence[Rule],
    documents: Sequence[Document],
    clauses: Sequence[Clause],
    prep: NoticePrep,
) -> None:
    """`report`(P6b 데이터 결과)의 `doc_requirements`·`conversion_rules`·`marks`를 채운다."""
    labels = {k: v for e in extractions for k, v in e.track_labels.items()}
    topics = {k: v for e in extractions for k, v in e.supports_topics.items()}
    forms = {k: v for e in extractions for k, v in e.form_labels.items()}
    finisher = _Finisher(prep, labels, {}, {}, report)
    points_items = {rule.points_item for rule in rules if rule.points_item}
    clause_paths = {clause.clause_id: clause.section_path for clause in clauses}
    clause_texts = {clause.clause_id: clause.text for clause in clauses}
    finished = []
    for extraction in extractions:
        for doc in extraction.doc_requirements:
            doc_id = doc.doc_requirement_id
            track = finisher.resolve_common_track(doc_id)
            track_id = track.apply_track_id if track else None
            doc = _check_points_codes(doc, points_items, report)
            if _is_apply_timed(doc, clause_paths, clause_texts):
                doc = _set_stage(doc, DocStage.APPLY, report, "신청 시점 표기라 APPLY로")
            else:
                doc = _move_to_review(doc, track_id, clause_paths, report)
            finished.append(
                doc.model_copy(
                    update={
                        "apply_track_id": track_id,
                        "supports_rule_ids": _list_rule_ids(
                            doc_id, topics.get(doc_id, []), track_id, rules, report
                        ),
                        "form_ref": _find_form_ref(doc, forms.get(doc_id), documents, clauses),
                        "natural_key": "|".join(
                            [doc.natural_key, track.natural_key if track else COMMON]
                        ),
                    }
                )
            )
    report.doc_requirements = _merge_same_keys(finished, "doc_requirement_id", report)
    conversions = [
        rule
        for e in extractions
        for each in e.conversion_rules
        if (rule := _resolve_unit(each, e.unit_refs, report.recruit_units, report)) is not None
    ]
    report.conversion_rules = _merge_same_keys(conversions, "conversion_rule_id", report)
    duplicates = [
        _link_selection_method(item, report)
        for e in extractions
        for item in e.duplicate_restrictions
    ]
    report.duplicate_restrictions = _mark_conflicts(
        _merge_same_keys(
            _merge_source_texts(duplicates, report), "duplicate_restriction_id", report
        )
    )
    actions = [
        _finish_action(item, finisher, report) for e in extractions for item in e.notice_actions
    ]
    report.notice_actions = [
        action.model_copy(update={"source_order": n})
        for n, action in enumerate(_merge_same_keys(actions, "notice_action_id", report), 1)
    ]


def _move_to_review(
    doc: DocRequirement,
    track_id: str | None,
    clause_paths: dict[str, list[str]],
    report: NoticeData,
) -> DocRequirement:
    """서류제출 대상자 발표가 있는 공고의 APPLY 서류를 REVIEW로 옮긴다(652).

    인터넷 신청자는 서류제출 대상자로 뽑힌 뒤 서류를 낸다. 공고문 서류 표는 「모든 신청자」라고만
    적고 그 흐름은 모집일정·신청방법 장에만 있어 서류 호출이 APPLY로 낸다(LH 국민임대 020962 등).
    근거 조항이 현장 방문·대리 신청 절에 있는 서류(신분증·도장·위임장)는 신청할 때 지참하므로 둔다.
    """
    if doc.doc_stage != DocStage.APPLY:
        return doc
    if not _list_action_schedules(ScheduleEvent.DOC_TARGET_ANNOUNCE, track_id, report):
        return doc
    paths = [" ".join(clause_paths.get(cid, [])) for cid in doc.evidence_clause_ids]
    if any(_ONSITE_PATH.search(_BLANK.sub("", path)) for path in paths):
        return doc
    return _set_stage(doc, DocStage.REVIEW, report, "서류제출 대상자 발표가 있어 REVIEW로")


def _is_apply_timed(
    doc: DocRequirement, clause_paths: dict[str, list[str]], clause_texts: dict[str, str]
) -> bool:
    """근거 조항이 신청할 때 낸다고 적었는지(864). 시점 표기 또는 「신청 시 제출서류」 절."""
    for clause_id in doc.evidence_clause_ids:
        if _APPLY_TIMING.search(_BLANK.sub(" ", clause_texts.get(clause_id, ""))):
            return True
        path = clause_paths.get(clause_id, [])
        if path and _APPLY_PATH.search(path[-1]):
            return True
    return False


def _set_stage(
    doc: DocRequirement, stage: DocStage, report: NoticeData, reason: str
) -> DocRequirement:
    """단계와 natural_key의 단계 칸(세 번째)을 함께 바꾼다. 같으면 그대로다."""
    if doc.doc_stage == stage:
        return doc
    report.marks.append(f"P6b {doc.doc_requirement_id}: {reason}")
    key = doc.natural_key.split("|")
    if len(key) >= 3 and key[2] == doc.doc_stage:
        key[2] = stage
    return doc.model_copy(update={"doc_stage": stage, "natural_key": "|".join(key)})


def _link_selection_method(item: DuplicateRestriction, report: NoticeData) -> DuplicateRestriction:
    if RestrictionCode.RESERVE_HOLD not in item.restriction_codes:
        return item
    if len(report.selection_methods) != 1:
        report.marks.append(f"P6b⑦ {item.duplicate_restriction_id}: 선정방식이 여럿이라 안 이음")
        return item
    method_id = report.selection_methods[0].selection_method_id
    return item.model_copy(update={"waitlist_selection_method_id": method_id})


def _merge_source_texts(
    items: list[DuplicateRestriction], report: NoticeData
) -> list[DuplicateRestriction]:
    """같은 제한을 비교 범위 문구만 다르게 말하면 한 행으로 합치고 `source_conflict`를 켠다.

    앞의 문구를 쓴다. 묶음이 공고문을 먼저 넣으므로 공고문 문구다(제주: 공고문은 "청년, 신혼·신생아,
    든든전세", Q&A는 "동일유형(청년)"). 다른 칸이 다르면 그대로 두어 다음 단계가 해시를 붙인다.
    """
    result: list[DuplicateRestriction] = []
    first_by_key: dict[str, int] = {}
    for item in items:
        i = first_by_key.get(item.natural_key)
        if i is None:
            first_by_key[item.natural_key] = len(result)
            result.append(item)
            continue
        first = result[i]
        if _dump_without_text(first) != _dump_without_text(item):
            result.append(item)
            continue
        first_text = _normalize_name(first.same_type_source_text or "")
        conflict = first_text != _normalize_name(item.same_type_source_text or "")
        if conflict:
            report.marks.append(
                f"P6b⑦ {item.duplicate_restriction_id}: 비교 범위 문구가 달라 앞의 것을 씀"
            )
        evidence = list(dict.fromkeys([*first.evidence_clause_ids, *item.evidence_clause_ids]))
        result[i] = first.model_copy(
            update={
                "evidence_clause_ids": evidence,
                "source_conflict": first.source_conflict or conflict,
            }
        )
    return result


def _dump_without_text(item: DuplicateRestriction) -> dict:
    return item.model_dump(
        mode="json",
        exclude={
            "duplicate_restriction_id",
            "same_type_source_text",
            "source_conflict",
            "evidence_clause_ids",
        },
    )


def _mark_conflicts(items: list[DuplicateRestriction]) -> list[DuplicateRestriction]:
    """같은 키에 내용이 다른 제한이 있으면(해시가 붙은 것) 그 키의 행 모두 `source_conflict`."""
    counts = Counter(_KEY_HASH.sub("", item.natural_key) for item in items)
    return [
        item.model_copy(update={"source_conflict": True})
        if counts[_KEY_HASH.sub("", item.natural_key)] > 1
        else item
        for item in items
    ]


def _finish_action(item: NoticeAction, finisher: _Finisher, report: NoticeData) -> NoticeAction:
    action_id = item.notice_action_id
    track = finisher.resolve_common_track(action_id)
    track_id = track.apply_track_id if track else None
    return item.model_copy(
        update={
            "apply_track_id": track_id,
            "deadline_schedule_item_id": _find_deadline(item, track_id, report),
            "doc_requirement_ids": _list_action_doc_ids(item, track_id, report),
            "natural_key": "|".join([item.natural_key, track.natural_key if track else COMMON]),
        }
    )


def _find_deadline(item: NoticeAction, track_id: str | None, report: NoticeData) -> str | None:
    event = _ACTION_EVENTS.get(item.action_kind)
    if event is None:
        return None
    found = _list_action_schedules(event, track_id, report)
    if (
        not found
        and item.action_kind == NoticeActionKind.DOC_SUBMIT
        and item.apply_status == _APPLICANT
    ):
        # 신청할 때 서류를 함께 내는 공고(현장접수 김제·익산)는 따로 서류제출 일정이 없다
        found = _list_action_schedules(ScheduleEvent.APPLY, track_id, report)
    if len({(s.starts_at, s.ends_at) for s in found}) == 1:
        return found[0].schedule_item_id  # 조건만 다르고 날짜가 같으면 어느 행이든 기한이 같다
    report.marks.append(f"P6b⑦ {item.notice_action_id}: {event} 일정 {len(found)}개, 기한 안 이음")
    return None


def _list_action_schedules(
    event: ScheduleEvent, track_id: str | None, report: NoticeData
) -> list[ScheduleItem]:
    return [
        s
        for s in report.schedule_items
        if s.event == event and (track_id is None or s.apply_track_id in (None, track_id))
    ]


def set_action_doc_ids(
    actions: Sequence[NoticeAction], docs: Sequence[DocRequirement]
) -> list[NoticeAction]:
    """공고 행동의 서류 잇기만 새 서류로 다시 한다(652 서류만 다시 부르기).

    경로는 행동에 이미 맞춘 것을 쓴다.
    """
    report = NoticeData(doc_requirements=list(docs))
    return [
        action.model_copy(
            update={
                "doc_requirement_ids": _list_action_doc_ids(action, action.apply_track_id, report)
            }
        )
        for action in actions
    ]


def _list_action_doc_ids(
    item: NoticeAction, track_id: str | None, report: NoticeData
) -> list[str] | None:
    for stage in _ACTION_STAGES.get(item.action_kind, ()):
        found = [
            d.doc_requirement_id
            for d in report.doc_requirements
            if d.doc_stage == stage and (track_id is None or d.apply_track_id in (None, track_id))
        ]
        if found:
            return found
    return None


def _list_rule_ids(
    doc_id: str,
    topics: Sequence[str],
    track_id: str | None,
    rules: Sequence[Rule],
    report: NoticeData,
) -> list[str] | None:
    found: list[str] = []
    for topic in topics:
        wanted = _normalize_topic(topic)
        ids = [
            rule.rule_id
            for rule in rules
            if rule.topic_code
            and _normalize_topic(rule.topic_code) == wanted
            and (track_id is None or rule.apply_track_id in (None, track_id))
        ]
        if not ids:
            report.marks.append(f"P6b {doc_id}: topic {topic}의 규칙을 못 찾음")
        found += ids
    return list(dict.fromkeys(found)) or None


def _normalize_topic(topic: str) -> str:
    """topic 비교용. 점수 단계(_1)와 `POINTS_`를 뺀다(POINTS_SUBSCRIPTION_2 → SUBSCRIPTION)."""
    return _POINTS_STEP.sub("", topic.strip().upper()).removeprefix("POINTS_")


def _check_points_codes(
    doc: DocRequirement, points_items: set[str], report: NoticeData
) -> DocRequirement:
    """조건의 배점 항목 코드가 이 공고 규칙에 없으면 판정하지 않는 서류로 내린다."""
    if doc.condition is None:
        return doc
    condition = doc.model_dump(mode="json", by_alias=True)["condition"]
    unknown = sorted(_list_points_codes(condition) - points_items)
    if not unknown:
        return doc
    report.marks.append(f"P6b {doc.doc_requirement_id}: 규칙에 없는 배점 항목 {unknown}")
    return doc.model_copy(
        update={
            "condition": None,
            "method": JudgmentMethod.UNSUPPORTED,
            "reason_text": doc.reason_text or doc.source_label,
        }
    )


def _list_points_codes(node: Any) -> set[str]:
    if isinstance(node, list):
        return {code for item in node for code in _list_points_codes(item)}
    if not isinstance(node, dict):
        return set()
    codes = {node["points_selected"]} if isinstance(node.get("points_selected"), str) else set()
    return codes.union(*(_list_points_codes(value) for value in node.values()))


def _find_form_ref(
    doc: DocRequirement,
    form_label: str | None,
    documents: Sequence[Document],
    clauses: Sequence[Clause],
) -> FormRef | None:
    """양식을 구하는 서류만 찾는다. 양식 표기가 있으면 그것으로, 없으면 서류명으로 찾는다."""
    if not any(kind in _FORM_ACQUIRE for kind in doc.acquire_types):
        return None
    for name in filter(None, [form_label, doc.source_label, doc.name]):
        target = _normalize_name(name)
        if len(target) < _MIN_NAME_CHARS:
            continue
        attached = [
            d
            for d in documents
            if d.document_kind == DocumentKind.FORM
            and target in _normalize_name(_EXTENSION.sub("", d.source_label))
        ]
        if len(attached) == 1:
            return FormRef(document_id=attached[0].document_id)
        if attached:
            continue
        heads = [c for c in clauses if _is_form_head(c, target)]
        if len(heads) == 1 and heads[0].page_index is not None:
            # 사람이 보는 쪽 번호(1부터). 양식이 어디서 끝나는지는 몰라 시작 쪽만 둔다
            return FormRef(document_id=heads[0].document_id, page_from=heads[0].page_index + 1)
    return None


def _is_form_head(clause: Clause, target: str) -> bool:
    if clause.parent_clause_id:
        return False
    head = clause.text[:_HEAD_CHARS]
    if _FORM_HEAD.search(head) and target in _normalize_name(head):
        return True
    title = next((part for part in _TITLE_END.split(clause.text) if part.strip()), "")
    title = _TITLE_NOTE.sub("", title)
    return len(title) <= _TITLE_MAX_CHARS and _normalize_name(title).endswith(target)


def _resolve_unit(
    rule: ConversionRule,
    unit_refs: dict[str, str],
    units: Sequence[RecruitUnit],
    report: NoticeData,
) -> ConversionRule | None:
    if rule.applies_to.kind != ConversionTargetKind.RECRUIT_UNIT:
        return rule
    label = unit_refs.get(rule.conversion_rule_id, "")
    found = [u for u in units if _normalize_name(u.name) == _normalize_name(label)]
    if len(found) != 1:
        report.marks.append(f"P6b {rule.conversion_rule_id}: 모집단위 '{label}'를 못 맞춰 버림")
        return None
    target = rule.applies_to.model_copy(update={"ref": found[0].recruit_unit_id})
    return rule.model_copy(update={"applies_to": target})


def _normalize_name(text: str) -> str:
    return _NAME_NOISE.sub("", text)

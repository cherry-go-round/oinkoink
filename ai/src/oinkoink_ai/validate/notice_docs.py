"""공고 단위 마무리(P6b)의 서류·전환 기준 부분(286). LLM을 다시 부르지 않는다.

입력은 서류 절·전환 기준 묶음의 추출 결과와 P6b를 마친 규칙·모집단위다.
- 경로: 표기를 P2c 경로로 맞춘다. 못 맞추면 경로 없이(공고 공통) 둔다.
- `supports_rule_ids`: LLM은 다른 호출의 규칙 id를 모르므로 topic_code를 내고, 같은 경로(또는 공통)
  규칙 중 같은 topic_code의 id로 푼다. 못 찾으면 비우고 기록한다.
- ⑥ `form_ref`: 양식 문서 이름이나 공고문 양식의 제목 줄이 서류명으로 끝나고(또는 서식 조항
  머리에 양식 표기가 나오고), 후보가 하나일 때만 잇는다. 틀린 양식보다 없는 게 낫다.
- natural_key: 서류명|대상자|단계에 경로 키를 붙인다. 같은 키의 같은 내용은 합치고(근거 합침),
  내용이 다르면 뒤의 것에 내용 해시를 붙인다(`notice_data`와 같다).
- 전환 기준: 모집단위 이름을 id로 맞춘다. 못 맞추면 버린다(다른 주택에 적용되면 안 된다).
모든 판단은 `marks`에 남아 처리 기록(report.json)에 들어간다.
"""

from __future__ import annotations

import re
from collections.abc import Sequence

from oinkoink_ai.extract.notice_prep import NoticePrep
from oinkoink_ai.extract.rules import DocExtraction
from oinkoink_ai.schema.codes import (
    AcquireType,
    ConversionTargetKind,
    DocumentKind,
)
from oinkoink_ai.schema.models import (
    Clause,
    ConversionRule,
    DocRequirement,
    Document,
    FormRef,
    RecruitUnit,
    Rule,
)
from oinkoink_ai.validate.notice_data import NoticeData, _Finisher, _merge_same_keys
from oinkoink_ai.validate.notice_finish import COMMON

_FORM_ACQUIRE = (AcquireType.NOTICE_FORM, AcquireType.POST_FORM)
_FORM_HEAD = re.compile(r"서식|양식|\[?\s*별지")
_HEAD_CHARS = 120  # 서식 조항 머리로 보는 글자 수
_TITLE_MAX_CHARS = 60  # 양식 제목 줄로 보는 글자 수
_MIN_NAME_CHARS = 3  # 이보다 짧은 이름은 잇는 데 쓰지 않는다
_EXTENSION = re.compile(r"\.[A-Za-z0-9]{2,5}$")
_TITLE_END = re.compile(r"\n|\|")
_TITLE_NOTE = re.compile(r"\s*\([^)]*\)\s*$")  # "동의서 (임대주택 입주신청자용/자격검증용)"
# 이름을 비교할 때 지우는 글자(가운뎃점이 "·"·"･"·"ㆍ"·"‧"로 갈린다)
_NAME_NOISE = re.compile(r"[\s·･ㆍ‧・]")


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
    finished = []
    for extraction in extractions:
        for doc in extraction.doc_requirements:
            doc_id = doc.doc_requirement_id
            track = finisher.resolve_common_track(doc_id)
            track_id = track.apply_track_id if track else None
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


def _list_rule_ids(
    doc_id: str,
    topics: Sequence[str],
    track_id: str | None,
    rules: Sequence[Rule],
    report: NoticeData,
) -> list[str] | None:
    found: list[str] = []
    for topic in topics:
        ids = [
            rule.rule_id
            for rule in rules
            if rule.topic_code == topic
            and (track_id is None or rule.apply_track_id in (None, track_id))
        ]
        if not ids:
            report.marks.append(f"P6b {doc_id}: topic {topic}의 규칙을 못 찾음")
        found += ids
    return list(dict.fromkeys(found)) or None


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

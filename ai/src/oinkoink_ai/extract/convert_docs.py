"""서류·전환 기준·중복 제한·공고 행동의 LLM 출력 → 스키마 객체(286).

`convert.py`와 같은 검사(SCHEMA_INVALID·NO_EVIDENCE)를 하고, 숫자 원문 대조는 검증
(`validate/checks.validate_doc_values`)이 같은 자리에 꽂는다.
- 경로·규칙·양식·모집단위 연결은 P6b(`validate/notice_docs.py`)가 한다. 여기서는 원문 표기와
  topic_code를 곁에 둔다.
- 낼 사람의 조건식을 읽지 못한 서류는 조건을 비우지 않고 UNSUPPORTED로 둔다. 조건을 비우면
  "모든 신청자"로 읽힌다.
"""

import re
from dataclasses import dataclass, field
from typing import Any

from pydantic import ValidationError

from oinkoink_ai.extract.bundles import Bundle
from oinkoink_ai.extract.convert import (
    ConvertedBundle,
    ObjectFailure,
    _Converter,
    _find_hash_prefix,
    _parse_scalar,
    _summarize_error,
)
from oinkoink_ai.extract.llm_models import (
    DOC_DETAIL_FIELDS,
    LLMConversionExtraction,
    LLMConversionRule,
    LLMDocExtraction,
    LLMDocRequirement,
    LLMDuplicateExtraction,
    LLMDuplicateRestriction,
    LLMNoticeAction,
    LLMNoticeActionExtraction,
)
from oinkoink_ai.schema.codes import (
    ConversionLimitKind,
    ConversionTargetKind,
    DocStage,
    FailureReason,
    JudgmentMethod,
    MemberRelation,
    NoticeActionKind,
    RestrictionTarget,
    ValidationStatus,
)
from oinkoink_ai.schema.models import (
    ConversionRule,
    DocRequirement,
    DuplicateRestriction,
    NoticeAction,
)

_NOT_STATED = "NOT_STATED"
_DEFAULT_ROUNDING = "FLOOR_WON"  # 공고에 없으면 원 미만 절사(API 명세 A18)
_DEFAULT_APPLY_STATUS = "신청자"
_OBJECTION = "소명"  # 부적격 소명은 전체 서류 제출이 아니라 OTHER다(전북 표본)
# 이 제목 아래 서류는 뽑힌 뒤 낸다. SH "심사서류 제출안내"에서 대학생 표만 REVIEW로 나왔다
_REVIEW_PATH = re.compile(
    r"심사\s*서류|서류\s*심사|서류\s*제출\s*대상자|계층별\s*제출\s*서류|^공통\s*제출$"
)
_ALWAYS = "ALL"
_RATIO_LIMITS = (ConversionLimitKind.RATIO_OF_RENT, ConversionLimitKind.RATIO_OF_DEPOSIT)


@dataclass
class ConvertedDocs:
    doc_requirements: list[DocRequirement] = field(default_factory=list)
    conversion_rules: list[ConversionRule] = field(default_factory=list)
    duplicate_restrictions: list[DuplicateRestriction] = field(default_factory=list)
    notice_actions: list[NoticeAction] = field(default_factory=list)
    failures: list[ObjectFailure] = field(default_factory=list)
    track_labels: dict[str, str] = field(default_factory=dict)  # 서류 id → 경로 표기
    supports_topics: dict[str, list[str]] = field(default_factory=dict)  # 서류 id → topic_code
    form_labels: dict[str, str] = field(default_factory=dict)  # 서류 id → 양식 원문 표기
    unit_refs: dict[str, str] = field(default_factory=dict)  # 전환 id → 모집단위 이름


def convert_doc_extraction(
    extraction: LLMDocExtraction, bundle: Bundle, *, notice_version_id: str
) -> ConvertedDocs:
    """id는 `DR-{해시 8자}-{묶음 id}-{nn}` 꼴의 임시 id다(`convert_extraction`과 같다)."""
    prefix = f"{_find_hash_prefix(bundle)}-{bundle.bundle_id}"
    converter = _DocConverter(bundle, notice_version_id)
    for n, doc in enumerate(extraction.doc_requirements, 1):
        converter.add_doc(doc, f"DR-{prefix}-{n:02d}")
    return converter.result


def convert_conversion_extraction(
    extraction: LLMConversionExtraction, bundle: Bundle, *, notice_version_id: str
) -> ConvertedDocs:
    prefix = f"{_find_hash_prefix(bundle)}-{bundle.bundle_id}"
    converter = _DocConverter(bundle, notice_version_id)
    for n, rule in enumerate(extraction.conversion_rules, 1):
        converter.add_conversion(rule, f"CV-{prefix}-{n:02d}")
    return converter.result


def convert_duplicate_extraction(
    extraction: LLMDuplicateExtraction, bundle: Bundle, *, notice_version_id: str
) -> ConvertedDocs:
    prefix = f"{_find_hash_prefix(bundle)}-{bundle.bundle_id}"
    converter = _DocConverter(bundle, notice_version_id)
    for n, restriction in enumerate(extraction.duplicate_restrictions, 1):
        converter.add_duplicate(restriction, f"DX-{prefix}-{n:02d}")
    return converter.result


def convert_notice_action_extraction(
    extraction: LLMNoticeActionExtraction, bundle: Bundle, *, notice_version_id: str
) -> ConvertedDocs:
    prefix = f"{_find_hash_prefix(bundle)}-{bundle.bundle_id}"
    converter = _DocConverter(bundle, notice_version_id)
    for n, action in enumerate(extraction.notice_actions, 1):
        converter.add_notice_action(action, f"NA-{prefix}-{n:02d}", n)
    return converter.result


class _DocConverter:
    def __init__(self, bundle: Bundle, notice_version_id: str):
        self.notice_version_id = notice_version_id
        self.section_path = bundle.section_path
        self.result = ConvertedDocs()
        scratch = ConvertedBundle(failures=self.result.failures)
        self.common = _Converter(bundle, scratch, {}, {})  # 조건식·JSON·근거 검사

    def fail(self, key: str, reason: FailureReason, detail: str) -> None:
        self.result.failures.append(ObjectFailure(key, reason, detail))

    def add_doc(self, doc: LLMDocRequirement, doc_id: str) -> None:
        detail = self.load_detail(doc_id, doc.detail_json)
        method = doc.method.strip().upper()
        if method == JudgmentMethod.SELF_CHECK:  # 자가 확인은 쓰지 않는다(-392)
            method = JudgmentMethod.UNSUPPORTED
            detail.setdefault("reason_text", doc.source_label)
        condition = None
        if method == JudgmentMethod.ENGINE and doc.condition_json.strip():
            condition = self.common.parse_expr(doc_id, doc.condition_json)
            if condition is None:
                method = JudgmentMethod.UNSUPPORTED
                detail.setdefault("reason_text", doc.source_label)
        subject = doc.subject.strip().upper()
        if subject not in set(MemberRelation):
            self.fail(doc_id, FailureReason.SCHEMA_INVALID, f"대상자 코드 {doc.subject!r}")
            subject = MemberRelation.OTHER
        form_label = detail.pop("form_label", None)
        stage = doc.doc_stage.strip().upper()
        if stage == DocStage.APPLY and _REVIEW_PATH.search(" ".join(self.section_path)):
            stage = DocStage.REVIEW
        values = {
            "doc_requirement_id": doc_id,
            "notice_version_id": self.notice_version_id,
            "name": doc.name.strip(),
            "source_label": doc.source_label.strip() or doc.name.strip(),
            "condition": condition,
            "doc_stage": stage,
            "acquire_types": [a.strip().upper() for a in doc.acquire_types if a.strip()],
            "method": method,
            "validation_status": ValidationStatus.PASSED,
            "evidence_clause_ids": self.common.filter_evidence(doc_id, doc.evidence_clause_ids),
            "natural_key": "|".join([_remove_spaces(doc.name), subject, stage]),
            **detail,
        }
        if self.build(doc_id, DocRequirement, values, self.result.doc_requirements):
            self.result.track_labels[doc_id] = doc.apply_track_label
            self.result.supports_topics[doc_id] = [
                code.strip().upper() for code in doc.supports_topic_codes if code.strip()
            ]
            if isinstance(form_label, str) and form_label.strip():
                self.result.form_labels[doc_id] = form_label.strip()

    def add_conversion(self, rule: LLMConversionRule, rule_id: str) -> None:
        kind = rule.applies_to_kind.strip().upper() or ConversionTargetKind.NOTICE
        ref = rule.applies_to_ref.strip()
        direction = rule.direction.strip().upper()
        applies_if = rule.applies_if_key.strip() or _ALWAYS
        parts = [str(kind), *([ref] if kind != ConversionTargetKind.NOTICE else [])]
        parts += [*([applies_if] if applies_if != _ALWAYS else []), direction]
        values = {
            "conversion_rule_id": rule_id,
            "notice_version_id": self.notice_version_id,
            "applies_to": {
                "kind": kind,
                "ref": self.notice_version_id if kind == ConversionTargetKind.NOTICE else ref,
            },
            "applies_if_key": applies_if,
            "direction": direction,
            "annual_rate": self.parse_ratio(rule_id, rule.annual_rate),
            "step_amount": self.parse_won(rule_id, rule.step_amount, "step_amount"),
            "limit": self.build_limit(rule_id, rule.limit_kind, rule.limit_value),
            "rent_floor": self.parse_won(rule_id, rule.rent_floor, "rent_floor"),
            "formula_text": rule.formula_text.strip() or None,
            "rounding": _normalize_rounding(rule.rounding),
            "evidence_clause_ids": self.common.filter_evidence(rule_id, rule.evidence_clause_ids),
            "natural_key": "|".join(parts),
        }
        if self.build(rule_id, ConversionRule, values, self.result.conversion_rules):
            if kind == ConversionTargetKind.RECRUIT_UNIT:
                self.result.unit_refs[rule_id] = ref

    def add_duplicate(self, restriction: LLMDuplicateRestriction, restriction_id: str) -> None:
        codes = sorted({code.strip().upper() for code in restriction.restriction_codes})
        basis = restriction.compare_basis.strip().upper()
        values = {
            "duplicate_restriction_id": restriction_id,
            "notice_version_id": self.notice_version_id,
            "restriction_codes": codes,
            "same_type_source_text": restriction.same_type_source_text.strip() or None,
            "compare_basis": basis,
            "release_events": [
                {"restriction_code": e.restriction_code.strip().upper(), "event": e.event.strip()}
                for e in restriction.release_events
            ]
            or None,
            "region_scope": restriction.region_scope.strip() or None,
            "target": RestrictionTarget.SELF,
            "source_conflict": False,
            "validation_status": ValidationStatus.PASSED,
            "evidence_clause_ids": self.common.filter_evidence(
                restriction_id, restriction.evidence_clause_ids
            ),
            "natural_key": "|".join(["+".join(codes), basis]),
        }
        self.build(restriction_id, DuplicateRestriction, values, self.result.duplicate_restrictions)

    def add_notice_action(self, action: LLMNoticeAction, action_id: str, order: int) -> None:
        kind = action.action_kind.strip().upper()
        status = action.apply_status.strip() or _DEFAULT_APPLY_STATUS
        if kind == NoticeActionKind.DOC_SUBMIT and _OBJECTION in status + action.source_label:
            kind = NoticeActionKind.OTHER
        values = {
            "notice_action_id": action_id,
            "notice_version_id": self.notice_version_id,
            "action_kind": kind,
            "apply_status": status,
            "method_text": action.method_text.strip() or None,
            "source_label": action.source_label.strip() or status,
            "source_order": order,
            "validation_status": ValidationStatus.PASSED,
            "evidence_clause_ids": self.common.filter_evidence(
                action_id, action.evidence_clause_ids
            ),
            "natural_key": "|".join([kind, _remove_spaces(status)]),
        }
        if self.build(action_id, NoticeAction, values, self.result.notice_actions):
            self.result.track_labels[action_id] = action.apply_track_label

    def build(self, key: str, model: type, values: dict[str, Any], into: list) -> bool:
        try:
            into.append(model(**values))
        except ValidationError as error:
            self.fail(key, FailureReason.SCHEMA_INVALID, _summarize_error(error))
            return False
        return True

    def load_detail(self, key: str, text: str) -> dict[str, Any]:
        detail = self.common.load_json(key, text or "{}", "detail_json")
        if not isinstance(detail, dict):
            if detail is not None:
                self.fail(key, FailureReason.SCHEMA_INVALID, "detail_json이 JSON 객체가 아님")
            return {}
        unknown = sorted(set(detail) - set(DOC_DETAIL_FIELDS))
        if unknown:
            self.fail(key, FailureReason.SCHEMA_INVALID, f"detail_json 칸 {unknown}")
        return {n: v for n, v in detail.items() if n in DOC_DETAIL_FIELDS and v not in (None, "")}

    def build_limit(self, key: str, kind_text: str, value_text: str) -> dict[str, Any] | None:
        kind = kind_text.strip().upper()
        if not kind:
            return None
        if kind in _RATIO_LIMITS:
            value = self.parse_ratio(key, value_text)
        else:
            value = _parse_scalar(value_text)
        if value is None:
            self.fail(key, FailureReason.SCHEMA_INVALID, f"한도 {kind}의 값이 없음")
            return None
        return {"kind": kind, "value": value}

    def parse_ratio(self, key: str, text: str) -> float | None:
        """비율(소수). LLM이 %로 내면("6") 100으로 나눈다."""
        cleaned = text.strip().rstrip("%")
        if not cleaned:
            return None
        try:
            value = float(cleaned)
        except ValueError:
            self.fail(key, FailureReason.SCHEMA_INVALID, f"비율 값 {text!r}이 숫자가 아님")
            return None
        return round(value / 100, 6) if value > 1 else value

    def parse_won(self, key: str, text: str, name: str) -> int | None:
        cleaned = text.strip().replace(",", "")
        if not cleaned:
            return None
        try:
            return int(cleaned)
        except ValueError:
            self.fail(key, FailureReason.SCHEMA_INVALID, f"{name} 값 {text!r}이 정수가 아님")
            return None


def _normalize_rounding(text: str) -> str:
    rounding = text.strip()
    return _DEFAULT_ROUNDING if not rounding or rounding == _NOT_STATED else rounding


def _remove_spaces(text: str) -> str:
    return "".join(text.split())

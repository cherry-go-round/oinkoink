"""LLM 출력(`llm_models`) → 스키마 객체(Rule·LookupTable·HouseholdScope).

여기서 하는 검사는 변환에 필요한 것뿐이다(SYS-06 ①②의 일부):
- SCHEMA_INVALID: 조건식 JSON·문법, 없는 세대범위·값참조표 키, 스키마 모델 불통과
- NO_EVIDENCE: 근거 id가 이 묶음 입력에 없음
- UNKNOWN_COLUMN(사유 코드 아님): 규칙 조건식이 컬럼 목록 밖 칸이나 선택지 밖 값만 문제다. 규칙을
  미등록(UNSUPPORTED)으로 바꿔 두고, 재추출 지시에는 실패로 넣는다. 질문을 만들지 않는다
숫자 원문 대조·빠뜨림·계층 섞임은 검증(227 `validate/`)이 같은 자리(`validate` 콜백)에 꽂는다.
모델을 만들 수 없는 객체(조건식이 깨졌거나 근거가 하나도 맞지 않음)는 결과에서 빠지고
실패 목록에만 남는다.
"""

import hashlib
import json
import re
from collections import Counter
from dataclasses import dataclass, field, replace
from typing import Any

from pydantic import TypeAdapter, ValidationError

from oinkoink_ai.extract.bundles import Bundle
from oinkoink_ai.extract.columns import (
    COLUMN_OPTIONS,
    DERIVED_VALUES,
    LIST_COLUMNS,
    MEMBER_COLUMNS,
    USER_COLUMNS,
)
from oinkoink_ai.extract.llm_models import (
    SELECTION_DETAIL_FIELDS,
    SELECTION_STEPS,
    LLMExtraction,
    LLMHouseholdScope,
    LLMLookupTable,
    LLMRule,
    LLMSelectionExtraction,
    LLMSelectionMethod,
)
from oinkoink_ai.floor_plan.names import SIDO_ALIASES
from oinkoink_ai.reference.urban_income import fill_percent_cells
from oinkoink_ai.schema.codes import (
    Certainty,
    FailureReason,
    JudgmentMethod,
    ScopeUnitKind,
    ValidationStatus,
)
from oinkoink_ai.schema.expr import Expr, Operand
from oinkoink_ai.schema.models import HouseholdScope, LookupTable, Rule, ScopeUnit, SelectionMethod

BUNDLE_TARGET = "(묶음)"  # 묶음 전체 실패(출력 없음 등)의 대상 표기
# 경로 id는 P6b가 붙인다. 그 전까지 경로가 필수인 객체(선정방식·공급 배정)에 넣는 자리표시(230)
PENDING_TRACK_ID = "AT-PENDING"
_EXPR = TypeAdapter(Expr)
_OPERAND = TypeAdapter(Operand)
_DEFAULT_BASE_DATE = {"notice": "notice_date"}
_CHILD_SUFFIX = re.compile(r"-(?:i\d+|r\d+)$")
UNKNOWN_COLUMN = "UNKNOWN_COLUMN"
_COLUMN_HINT = "(카탈로그 밖)"
# 판정 엔진이 판정 불가로 읽는 칸 이름 앞붙이(`judgment/context.py`)
_UNSUPPORTED_FIELD_PREFIX = "UNSUPPORTED|"
# 칸 없는 요건의 자리표시(-639). LLM이 미등록 규칙의 조건식에 일부러 쓴다(`judgment/context.py`)
_NO_COLUMN_FIELD_PREFIX = "NO_COLUMN|"
ALWAYS_TRUE = {"cmp": "==", "left": {"const": True}, "right": {"const": True}}
_POINTS_EFFECTS = {"ADD_POINTS", "SUBTRACT_POINTS"}
_POINTS_STEP = re.compile(r"_\d+$")
# 원문 조건 요약 끝의 배점 단계 글자·순위 괄호("⑤ 납입횟수 가", "④ 소득수준 (2순위)")
_POINTS_LABEL_TAIL = re.compile(r"(?:\s+[가나다라마바사]|\s*\([^)]*\))+\s*$")


@dataclass(frozen=True)
class ObjectFailure:
    """검사 실패 1건. reason이 FailureReason이 아니면(UNKNOWN_COLUMN·NOT_COVERED·OUT_OF_SCOPE 등)
    재추출 지시에만 쓰고 객체의 failure_reasons에는 넣지 않는다."""

    target_key: str  # LLM 임시 키(R1·LT1·HS1), 조항 id(빠뜨림) 또는 BUNDLE_TARGET
    reason: FailureReason | str
    detail: str

    @property
    def is_code(self) -> bool:
        return isinstance(self.reason, FailureReason)

    def describe(self) -> str:
        return f"{self.target_key} {self.reason}: {self.detail}"


@dataclass
class ConvertedBundle:
    rules: list[Rule] = field(default_factory=list)
    lookup_tables: list[LookupTable] = field(default_factory=list)
    household_scopes: list[HouseholdScope] = field(default_factory=list)
    unextracted: list[str] = field(default_factory=list)
    failures: list[ObjectFailure] = field(default_factory=list)
    # 스키마 id → LLM 임시 키. 실패 이유를 객체에 다시 붙일 때 쓴다
    keys: dict[str, str] = field(default_factory=dict)
    # 규칙 id → LLM이 적은 신청 경로 표기(계층 섞임 검사용. 경로 id는 P6b에서 붙는다)
    track_labels: dict[str, str] = field(default_factory=dict)
    # 선정방식(경로 id는 PENDING_TRACK_ID). 경로 표기는 track_labels에 선정방식 id로 있다(230)
    selection_methods: list[SelectionMethod] = field(default_factory=list)


def convert_extraction(
    extraction: LLMExtraction, bundle: Bundle, *, notice_version_id: str
) -> ConvertedBundle:
    """LLM 출력을 스키마 객체로 바꾼다. id는 `R-{해시 8자}-{묶음 id}-{nn}` 꼴의 임시 id다."""
    prefix = f"{_find_hash_prefix(bundle)}-{bundle.bundle_id}"
    result = ConvertedBundle(unextracted=list(extraction.unextracted))
    hs_ids = _assign_ids(result, extraction.household_scopes, f"HS-{prefix}")
    lt_ids = _assign_ids(result, extraction.lookup_tables, f"LT-{prefix}")
    rule_ids = _assign_ids(result, extraction.rules, f"R-{prefix}")
    converter = _Converter(bundle, result, hs_ids, lt_ids)
    for scope in extraction.household_scopes:
        converter.add_household_scope(scope, hs_ids[scope.key], notice_version_id)
    result.household_scopes = _separate_scope_keys(result.household_scopes)
    for table in extraction.lookup_tables:
        converter.add_lookup_table(table, lt_ids[table.key], notice_version_id)
    for order, rule in enumerate(extraction.rules, 1):
        converter.add_rule(rule, rule_ids[rule.key], notice_version_id, order)
    return result


def convert_selection_extraction(
    extraction: LLMSelectionExtraction, bundle: Bundle
) -> ConvertedBundle:
    """선정방식 출력(공고당 1회, 230). 결과는 `selection_methods`·`track_labels`에만 있다."""
    prefix = f"{_find_hash_prefix(bundle)}-{bundle.bundle_id}"
    result = ConvertedBundle()
    converter = _Converter(bundle, result, {}, {})
    for n, method in enumerate(extraction.selection_methods, 1):
        converter.add_selection_method(method, f"SM-{prefix}-{n:02d}")
    return result


def apply_validation_statuses(
    converted: ConvertedBundle, failures: list[ObjectFailure], bundle: Bundle
) -> ConvertedBundle:
    """규칙마다 validation_status·failure_reasons를 단다(스키마 4.6, 결정 62).

    실패가 걸린 규칙과, 미해결 참조가 나온 조항을 근거(또는 그 규칙이 쓰는 세대범위의 근거)로 쓴
    규칙은 UNRESOLVED다. 엔진이 계산할 규칙이 법령 별표를 인용한 행을 근거로 쓰면, 그 내용이 있어야
    계산될 수 있어 EXTERNAL_DEPENDENCY로 둔다(341). 다른 객체는 그대로 둔다.
    """
    reasons_by_key: dict[str, set[FailureReason]] = {}
    for failure in failures:
        if failure.is_code:
            reasons_by_key.setdefault(failure.target_key, set()).add(failure.reason)
    unresolved_sources = {ref.from_clause_id for ref in bundle.unresolved_refs}
    scope_evidence = {
        s.household_scope_id: s.evidence_clause_ids for s in converted.household_scopes
    }
    rules = []
    for rule in converted.rules:
        reasons = set(reasons_by_key.get(converted.keys.get(rule.rule_id, ""), set()))
        evidence = [*rule.evidence_clause_ids, *scope_evidence.get(rule.household_scope_id, [])]
        if {_CHILD_SUFFIX.sub("", cid) for cid in evidence} & unresolved_sources:
            reasons.add(FailureReason.REF_UNRESOLVED)
        if rule.method == JudgmentMethod.ENGINE and bundle.law_ref_clause_ids.intersection(
            rule.evidence_clause_ids
        ):
            reasons.add(FailureReason.EXTERNAL_DEPENDENCY)
        if reasons:
            rule = rule.model_copy(
                update={
                    "validation_status": ValidationStatus.UNRESOLVED,
                    "failure_reasons": sorted(reasons),
                }
            )
        rules.append(rule)
    return replace(converted, rules=rules)


def _separate_scope_keys(scopes: list[HouseholdScope]) -> list[HouseholdScope]:
    """같은 경로·항목·구성원인데 적용 조건만 다른 세대범위는 키 끝에 조건식 해시 8자를 붙인다."""
    counts = Counter(s.natural_key for s in scopes)
    separated = []
    for scope in scopes:
        if counts[scope.natural_key] > 1:
            when = scope.model_dump(mode="json", by_alias=True)["applies_when"]
            digest = hashlib.sha256(json.dumps(when, sort_keys=True).encode()).hexdigest()[:8]
            scope = scope.model_copy(update={"natural_key": f"{scope.natural_key}|{digest}"})
        separated.append(scope)
    return separated


def _find_hash_prefix(bundle: Bundle) -> str:
    """조항 id `C-{content_hash 8자}-…`에서 해시 앞부분을 꺼낸다."""
    return bundle.clause_ids[0].split("-")[1] if bundle.clause_ids else "x"


def _assign_ids(
    result: ConvertedBundle,
    objects: list[LLMRule] | list[LLMLookupTable] | list[LLMHouseholdScope],
    prefix: str,
) -> dict[str, str]:
    ids: dict[str, str] = {}
    for n, obj in enumerate(objects, 1):
        if obj.key in ids:
            result.failures.append(
                ObjectFailure(obj.key, FailureReason.SCHEMA_INVALID, "같은 임시 키가 두 번 나옴")
            )
            continue
        ids[obj.key] = f"{prefix}-{n:02d}"
        result.keys[ids[obj.key]] = obj.key
    return ids


class _Converter:
    def __init__(
        self,
        bundle: Bundle,
        result: ConvertedBundle,
        hs_ids: dict[str, str],
        lt_ids: dict[str, str],
    ):
        self.bundle = bundle
        self.result = result
        self.hs_ids = hs_ids
        self.lt_ids = lt_ids

    def fail(self, key: str, reason: FailureReason, detail: str) -> None:
        self.result.failures.append(ObjectFailure(key, reason, detail))

    def add_rule(self, rule: LLMRule, rule_id: str, notice_version_id: str, order: int) -> None:
        evidence = self.filter_evidence(rule.key, rule.evidence_clause_ids)
        condition, method = self.parse_rule_condition(rule)
        is_unsupported = method == JudgmentMethod.UNSUPPORTED
        base_date = self.parse_base_date(rule.key, rule.base_date_json)
        scope_id = None
        if rule.household_scope_key:
            scope_id = self.hs_ids.get(rule.household_scope_key)
            if scope_id is None:
                self.fail(rule.key, FailureReason.SCHEMA_INVALID, "없는 세대범위 키")
        try:
            scope_unit = _build_scope_unit(rule.scope_unit_kind, rule.scope_unit_value)
        except ValueError:
            detail = f"scope_unit_kind 값 {rule.scope_unit_kind}"
            self.fail(rule.key, FailureReason.SCHEMA_INVALID, detail)
            return
        values: dict[str, Any] = {
            "rule_id": rule_id,
            "notice_version_id": notice_version_id,
            "evidence_clause_ids": evidence,
            "stage": rule.stage,
            "scope_unit": scope_unit,
            "subject_label": rule.subject_label,
            "household_scope_id": scope_id,
            "condition": condition,
            "base_date": base_date,
            "effect": {"kind": rule.effect_kind, "value": _parse_scalar(rule.effect_value)},
            "grade": rule.grade,
            "method": method,
            "certainty": Certainty.NEEDS_REVIEW if is_unsupported else rule.certainty,
            "conflict_group": rule.conflict_group or None,
            "fact_source": rule.fact_source,
            "validation_status": ValidationStatus.PASSED,
            "source_order": order,
            "source_label": rule.source_label,
            "topic_code": rule.topic_code.strip().upper(),
            "natural_key": _build_rule_natural_key(rule, scope_unit),
            **_build_points_item(rule),
        }
        self.build(rule.key, Rule, values, self.result.rules)
        self.result.track_labels[rule_id] = rule.apply_track_label

    def add_lookup_table(
        self, table: LLMLookupTable, table_id: str, notice_version_id: str
    ) -> None:
        source_id = _CHILD_SUFFIX.sub("", table.source_clause_id)
        if source_id not in self.bundle.evidence_ids:
            self.fail(table.key, FailureReason.NO_EVIDENCE, f"없는 원본 표 id {source_id}")
        evidence = self.filter_evidence(table.key, [source_id, *table.evidence_clause_ids])
        cells = {"|".join(cell.key): _to_number(cell.value) for cell in table.cells}
        unit = table.unit
        axes = [
            {"name": a.name, "values": [_parse_axis_value(v) for v in a.values]} for a in table.axes
        ]
        if _is_urban_income_percent_table(table):
            # 공고에 금액이 없어 비율로 낸 표(648-v1): 자료 연도의 도시근로자 월평균소득으로
            # 금액을 채운다
            filled = fill_percent_cells(axes, cells, self.bundle.text)
            if filled is None:
                detail = "비율 표인데 자료 연도(YYYY년 도시근로자)·가구원수 축·연도 자료를 못 찾음"
                self.fail(table.key, FailureReason.EXTERNAL_DEPENDENCY, detail)
            else:
                cells, unit = filled, "KRW/month"
        values = {
            "lookup_table_id": table_id,
            "notice_version_id": notice_version_id,
            "table_kind": table.table_kind,
            # LLM은 대표 표 조항 1개를 낸다. 여러 조항에 걸친 표는 P6b에서 합칠 때 늘린다(3.2 P27)
            "source_clause_ids": [source_id],
            "axes": axes,
            "cells": cells,
            "unit": unit,
            "origin": table.origin,
            "source_label": table.source_label,
            "evidence_clause_ids": evidence,
            "natural_key": "|".join(
                [
                    table.table_kind,
                    _normalize_track(table.apply_track_label),
                    table.variant_code,
                ]
            ).upper(),
        }
        self.build(table.key, LookupTable, values, self.result.lookup_tables)

    def add_household_scope(
        self, scope: LLMHouseholdScope, scope_id: str, notice_version_id: str
    ) -> None:
        members = []
        for member in scope.members:
            condition = (
                self.parse_expr(scope.key, member.condition_json) if member.condition_json else None
            )
            members.append({"relation": member.relation, "condition": condition})
        values = {
            "household_scope_id": scope_id,
            "notice_version_id": notice_version_id,
            "item": scope.item,
            "applies_when": (
                self.parse_expr(scope.key, scope.applies_when_json)
                if scope.applies_when_json
                else None
            ),
            "members": members,
            "exceptions": [{"source_label": text} for text in scope.exceptions] or None,
            "source_label": scope.source_label,
            "evidence_clause_ids": self.filter_evidence(scope.key, scope.evidence_clause_ids),
            "natural_key": "|".join(
                [
                    _normalize_track(scope.apply_track_label),
                    scope.item,
                    ",".join(sorted({m.relation for m in scope.members})),
                ]
            ).upper(),
        }
        self.build(scope.key, HouseholdScope, values, self.result.household_scopes)

    def add_selection_method(self, method: LLMSelectionMethod, method_id: str) -> None:
        """선정방식. 경로는 P6b가 맞추고, 같은 경로의 것은 P6b ④가 합친다."""
        key = method_id
        steps = [step.strip().upper() for step in method.steps if step.strip()]
        unknown = [step for step in steps if step not in SELECTION_STEPS]
        if unknown:
            self.fail(key, FailureReason.SCHEMA_INVALID, f"선정 단계 코드 {unknown}")
            steps = [step if step in SELECTION_STEPS else "OTHER" for step in steps]
        detail = self.load_json(key, method.detail_json or "{}", "detail_json")
        if not isinstance(detail, dict):
            if detail is not None:
                self.fail(key, FailureReason.SCHEMA_INVALID, "detail_json이 JSON 객체가 아님")
            detail = {}
        unknown_fields = sorted(set(detail) - set(SELECTION_DETAIL_FIELDS))
        if unknown_fields:
            self.fail(key, FailureReason.SCHEMA_INVALID, f"detail_json 칸 {unknown_fields}")
        values = {
            "selection_method_id": method_id,
            "apply_track_id": PENDING_TRACK_ID,
            "steps": steps,
            **{n: detail[n] for n in SELECTION_DETAIL_FIELDS if detail.get(n) not in (None, "")},
            "evidence_clause_ids": self.filter_evidence(key, method.evidence_clause_ids),
        }
        before = len(self.result.selection_methods)
        self.build(key, SelectionMethod, values, self.result.selection_methods)
        if len(self.result.selection_methods) > before:
            self.result.keys[method_id] = key
            self.result.track_labels[method_id] = method.apply_track_label

    def build(self, key: str, model: type, values: dict[str, Any], into: list) -> None:
        try:
            into.append(model(**values))
        except ValidationError as error:
            self.fail(key, FailureReason.SCHEMA_INVALID, _summarize_error(error))

    def filter_evidence(self, key: str, clause_ids: list[str]) -> list[str]:
        """입력에 있는 근거 id만 남긴다. 없는 id는 NO_EVIDENCE."""
        kept = list(dict.fromkeys(i for i in clause_ids if i in self.bundle.evidence_ids))
        missing = [i for i in clause_ids if i not in self.bundle.evidence_ids]
        if missing or not kept:
            self.fail(key, FailureReason.NO_EVIDENCE, f"없는 근거 id {missing or '(비어 있음)'}")
        return kept

    def parse_rule_condition(self, rule: LLMRule) -> tuple[Any, str]:
        """규칙 조건식과 판정 방식. 자가 확인은 없앴고(-392), 칸·값 문제뿐이면 미등록이다.

        값 검사는 Rule 모델이 한다. 미등록은 엔진이 조건식을 계산하지 않는다.
        """
        method = rule.method
        if method == JudgmentMethod.SELF_CHECK:
            method = JudgmentMethod.UNSUPPORTED
        if method == JudgmentMethod.UNSUPPORTED and not rule.condition_json.strip():
            return _EXPR.validate_python(ALWAYS_TRUE), method
        tree = self.load_json(rule.key, rule.condition_json, "조건식")
        if tree is None:
            return None, method
        problems = self.rewrite_refs(tree)
        if _has_no_column_placeholder(tree):
            # 칸 없는 요건 자리표시가 있으면 미등록이다(-639)
            method = JudgmentMethod.UNSUPPORTED
        if problems and all(_COLUMN_HINT in p for p in problems):
            for problem in problems:
                detail = f"{problem}. 질문을 만들지 말고 method=UNSUPPORTED로"
                self.fail(rule.key, UNKNOWN_COLUMN, detail)
            _mark_unknown_columns(tree)
            method = JudgmentMethod.UNSUPPORTED
            problems = []
        return self.validate_expr(rule.key, tree, problems), method

    def parse_expr(self, key: str, text: str) -> Any:
        """조건식 JSON 문자열 → 스키마 Expr. 문제가 있으면 실패를 남기고 None."""
        tree = self.load_json(key, text, "조건식")
        if tree is None:
            return None
        return self.validate_expr(key, tree, self.rewrite_refs(tree))

    def validate_expr(self, key: str, tree: Any, problems: list[str]) -> Any:
        if problems:
            for problem in problems:
                self.fail(key, FailureReason.SCHEMA_INVALID, problem)
            return None
        try:
            return _EXPR.validate_python(tree)
        except ValidationError as error:
            self.fail(key, FailureReason.SCHEMA_INVALID, f"조건식 문법: {_summarize_error(error)}")
            return None

    def parse_base_date(self, key: str, text: str) -> Any:
        tree = self.load_json(key, text, "기준일") if text else _DEFAULT_BASE_DATE
        try:
            return _OPERAND.validate_python(tree if tree is not None else _DEFAULT_BASE_DATE)
        except ValidationError as error:
            self.fail(key, FailureReason.SCHEMA_INVALID, f"기준일: {_summarize_error(error)}")
            return _OPERAND.validate_python(_DEFAULT_BASE_DATE)

    def load_json(self, key: str, text: str, what: str) -> Any:
        if not text.strip():
            self.fail(key, FailureReason.SCHEMA_INVALID, f"{what}이 비어 있음")
            return None
        try:
            return json.loads(text)
        except ValueError:
            self.fail(key, FailureReason.SCHEMA_INVALID, f"{what}이 JSON이 아님")
            return None

    def rewrite_refs(self, node: Any) -> list[str]:
        """임시 키를 id로 바꾸고, 시·도 옛 이름을 지금 이름으로 바꾸고, 컬럼 목록에 없는 컬럼을
        찾는다(제자리에서 고친다)."""
        problems: list[str] = []
        if isinstance(node, list):
            for child in node:
                problems += self.rewrite_refs(child)
            return problems
        if not isinstance(node, dict):
            return problems
        _rename_old_sido(node)
        if "scope" in node and ("quantify" in node or "agg" in node or "derived" in node):
            scope_id = self.hs_ids.get(node["scope"])
            if scope_id is None:
                problems.append(f"없는 세대범위 키 {node['scope']}")
            else:
                node["scope"] = scope_id
        if "lookup" in node:
            table_id = self.lt_ids.get(node["lookup"])
            if table_id is None:
                problems.append(f"없는 값참조표 키 {node['lookup']}")
            else:
                node["lookup"] = table_id
        if isinstance(node.get("user"), str) and not _is_known_column(node["user"], USER_COLUMNS):
            problems.append(f"목록에 없는 사용자 컬럼 {node['user']} {_COLUMN_HINT}")
        if isinstance(node.get("member"), str) and not _is_known_column(
            node["member"], MEMBER_COLUMNS
        ):
            problems.append(f"목록에 없는 세대원 컬럼 {node['member']} {_COLUMN_HINT}")
        if isinstance(node.get("derived"), str) and node["derived"] not in DERIVED_VALUES:
            problems.append(f"목록에 없는 파생값 {node['derived']}")
        problems += _list_option_problems(node)
        for value in node.values():
            problems += self.rewrite_refs(value)
        return problems


def _list_option_problems(node: dict[str, Any]) -> list[str]:
    """코드 칸을 선택지 밖 값과 비교하는 식과 목록 칸을 잘못 비교하는 식을 찾는다."""
    if "cmp" in node:
        operand, values = node.get("left"), [(node.get("right") or {}).get("const")]
    elif "in" in node:
        operand, values = node.get("in"), node.get("set") or []
    elif "contains" in node:
        operand, values = node.get("contains"), node.get("any_of") or []
    else:
        return []
    name = operand.get("user") if isinstance(operand, dict) else None
    if name in LIST_COLUMNS and "contains" not in node:
        return [f"목록 칸 {name}은 contains로 비교한다 {_COLUMN_HINT}"]
    if "contains" in node and name not in LIST_COLUMNS:
        return [f"{name}은 목록 칸이 아니다 {_COLUMN_HINT}"]
    options = COLUMN_OPTIONS.get(name) if isinstance(name, str) else None
    if options is None:
        return []
    return [
        f"{name}의 선택지에 없는 값 {value} {_COLUMN_HINT}"
        for value in values
        if value is not None and value not in options
    ]


def _is_known_column(name: str, known: Any) -> bool:
    """목록 칸이거나 칸 없는 요건 자리표시(-639)."""
    return name in known or name.startswith(_NO_COLUMN_FIELD_PREFIX)


def _has_no_column_placeholder(node: Any) -> bool:
    if isinstance(node, list):
        return any(_has_no_column_placeholder(child) for child in node)
    if not isinstance(node, dict):
        return False
    for kind in ("user", "member"):
        name = node.get(kind)
        if isinstance(name, str) and name.startswith(_NO_COLUMN_FIELD_PREFIX):
            return True
    return any(_has_no_column_placeholder(child) for child in node.values())


def _rename_old_sido(node: dict[str, Any]) -> None:
    """시·도·시·군·구 칸과 비교하는 값의 시·도 옛 이름을 지금 이름으로 바꾼다(633).

    원문이 「여수시」만 적으면 LLM이 「전라남도 여수시」로 쓰는데, 사용자 값은 지역 사전의
    「전남광주통합특별시 여수시」라 값 그대로 비교하면 맞는 사람이 없다.
    """
    if isinstance(node.get("in"), dict):
        name, values = node["in"].get("user"), node.get("set")
    elif node.get("cmp") and isinstance(node.get("left"), dict):
        right = node.get("right")
        name, values = node["left"].get("user"), [right] if isinstance(right, dict) else None
    else:
        return
    if not isinstance(name, str) or not name.endswith(("_sido", "_sigungu")) or not values:
        return
    if "in" in node:
        node["set"] = [_rename_sido_prefix(v) for v in values]
    elif isinstance(values[0].get("const"), str):
        values[0]["const"] = _rename_sido_prefix(values[0]["const"])


def _rename_sido_prefix(value: Any) -> Any:
    """「전라남도 여수시」→「전남광주통합특별시 여수시」, 「강원도」→「강원특별자치도」."""
    if not isinstance(value, str):
        return value
    sido, _, rest = value.strip().partition(" ")
    if sido not in SIDO_ALIASES:
        return value
    return f"{SIDO_ALIASES[sido]} {rest}" if rest else SIDO_ALIASES[sido]


def _mark_unknown_columns(node: Any) -> None:
    """목록 밖 칸 이름에 판정 불가 앞붙이를 붙인다. 화면 재료와 물을 칸에 나가지 않는다."""
    if isinstance(node, list):
        for child in node:
            _mark_unknown_columns(child)
    elif isinstance(node, dict):
        for kind, known in (("user", USER_COLUMNS), ("member", MEMBER_COLUMNS)):
            name = node.get(kind)
            if isinstance(name, str) and not _is_known_column(name, known):
                node[kind] = f"{_UNSUPPORTED_FIELD_PREFIX}{name}"
        for value in node.values():
            _mark_unknown_columns(value)


def _build_scope_unit(kind: str, value: str) -> ScopeUnit | None:
    if kind == "NONE":
        return None
    return ScopeUnit(kind=ScopeUnitKind(kind), value=_parse_scalar(value) or "")


def _build_rule_natural_key(rule: LLMRule, scope_unit: ScopeUnit | None) -> str:
    """임시 natural_key: 경로 원문 표기|적용단위|stage|topic_code.

    스키마 4.3은 apply_track.natural_key 기준이라 경로 id(P2c)가 생기면 P6b에서 다시 만든다.
    """
    scope = f"{scope_unit.kind.value}={scope_unit.value}" if scope_unit else "-"
    return "|".join(
        [_normalize_track(rule.apply_track_label), scope, rule.stage, rule.topic_code]
    ).upper()


def _build_points_item(rule: LLMRule) -> dict[str, str]:
    """가점·감점 규칙의 배점 항목(3.2 P34): topic_code에서 점수 단계(_1·_2·_3)를 뗀 코드.

    같은 항목 안에서는 하나만 친다(엔진). 이름은 원문 조건 요약에서 단계 글자·순위 괄호를 뗀 것이다
    ("⑤ 납입횟수 가" → "⑤ 납입횟수", 230). 이름을 따로 받는 칸은 출력 형식 grammar 크기 제한으로
    더하지 못했다(llm_models.LLMSelectionMethod).
    """
    if rule.effect_kind not in _POINTS_EFFECTS:
        return {}
    item = _POINTS_STEP.sub("", rule.topic_code.strip().upper()) or "POINTS_OTHER"
    label = _POINTS_LABEL_TAIL.sub("", rule.source_label).strip()
    return {"points_item": item, "points_item_label": label or rule.source_label}


def _normalize_track(label: str) -> str:
    return re.sub(r"\s+", "", label) or "COMMON"


def _parse_scalar(text: str) -> int | float | str | None:
    text = text.strip()
    if not text:
        return None
    try:
        return int(text)
    except ValueError:
        pass
    try:
        return float(text)
    except ValueError:
        return text


def _parse_axis_value(text: str) -> int | float | str:
    value = _parse_scalar(text)
    return text if value is None else value


def _is_urban_income_percent_table(table: LLMLookupTable) -> bool:
    """공고 밖 기준(EXTERNAL)의 소득 비율 표인지. 비율 단위는 percent·%로 적는다(648-v1)."""
    return (
        table.origin.strip().upper() == "EXTERNAL"
        and table.unit.strip().lower() in ("percent", "%")
        and table.table_kind.strip().upper() == "INCOME_THRESHOLD"
    )


def _to_number(value: float) -> int | float:
    return int(value) if float(value).is_integer() else value


def _summarize_error(error: ValidationError) -> str:
    first = error.errors()[0]
    where = ".".join(str(p) for p in first["loc"])
    return f"{where}: {first['msg']}"[:200]

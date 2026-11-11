"""재추출 뒤 최종 결과의 처리(P6 ④⑥⑧⑨⑩, ⑦·출력 없음, 값참조표·세대범위 실패 옮기기).

모두 코드이고 LLM을 다시 부르지 않는다. 묶음 1개 단위다. 묶음 사이의 일(경로 맞추기, 묶음끼리
충돌, 값참조표 합치기, natural_key 최종 중복)은 P6b(229)가 한다.
- ⑧ 계층 섞임이 남은 규칙은 버린다(제 계층 묶음에서 뽑힌다).
- ⑦ 끝내 덮이지 않은 조항, 재추출까지 출력이 없는 묶음의 본문 항목 → method = UNSUPPORTED 규칙.
  엔진은 이 조건을 NEEDS_REVIEW로 내려 '지원 가능'을 막는다. LLM이 unextracted에 이유를 적은
  조항은 만들지 않는다(그 조항을 쓰는 규칙의 certainty로 이미 표시된다).
- 값참조표·세대범위에는 validation_status 칸이 없어서, 그 실패를 그 객체를 쓰는 규칙에 옮긴다.
- ⑥ method = UNSUPPORTED 규칙은 UNRESOLVED(UNSUPPORTED).
- ④ 같은 natural_key: 조건이 같으면 하나로 합치고 근거를 합친다. 다르면 같은 conflict_group,
  certainty = NEEDS_REVIEW. 실패가 아니다(결정 63). 충돌이 아닌 두 경우는 묶지 않는다(304):
  무주택 조건끼리는 `all`로 합치고, 금지 효과가 낀 자가 확인 규칙은 각각 묻는 요건으로 둔다.
- ⑨ 뭉친 표 칸을 근거로 쓴 규칙, ⑩ 재추출 뒤 규칙 수가 크게 준 묶음의 규칙
  → certainty = NEEDS_REVIEW.
- ⑪ 취업준비생에게만 묻는 칸(졸업일·최종 학교 유형)을 쓰는 갈래에 `is_job_seeker == true`를,
  국가유공자에게만 묻는 칸(구분·상이 등급·통보 순위)을 쓰는 갈래에 `is_national_merit == true`를
  더한다(494·657, `job_seeker.py`).
"""

import json
import re
from collections.abc import Iterable, Mapping
from dataclasses import dataclass, field
from typing import Any

from oinkoink_ai.extract.bundles import Bundle
from oinkoink_ai.extract.convert import ALWAYS_TRUE, ObjectFailure
from oinkoink_ai.extract.rules import BundleExtraction
from oinkoink_ai.schema.codes import (
    Certainty,
    EffectKind,
    FactSource,
    FailureReason,
    Grade,
    JudgmentMethod,
    RuleStage,
    ValidationStatus,
)
from oinkoink_ai.schema.models import HouseholdScope, LookupTable, Rule
from oinkoink_ai.validate.checks import NOT_COVERED, OUT_OF_SCOPE, ClauseIndex
from oinkoink_ai.validate.job_seeker import add_job_seeker_gate, add_national_merit_gate

# ⑩ 재추출 뒤 급감: 1차 규칙이 이만큼 이상인데 최종이 절반 미만(154 B20: 7개 → 0개)
SHRINK_MIN_RULES = 4
SHRINK_RATIO = 0.5
# 엔진이 늘 참으로 보는 조건. UNSUPPORTED 규칙은 condition이 필수라 이것을 둔다
_CELL_NUMBER = re.compile(r"\d[\d,.]*")
_NUMERIC_CELL = re.compile(r"^[\d,.\s%원천만억()~\-]+$")
_BLOCKING_EFFECTS = (EffectKind.CANNOT_APPLY, EffectKind.VOID)


@dataclass
class BundleValidation:
    """묶음 1개의 검증 결과와 보고(처리 기록 S3 저장은 229)."""

    bundle_id: str
    rules: list[Rule] = field(default_factory=list)
    lookup_tables: list[LookupTable] = field(default_factory=list)
    household_scopes: list[HouseholdScope] = field(default_factory=list)
    unextracted: list[str] = field(default_factory=list)
    attempts: int = 0
    failures: list[ObjectFailure] = field(default_factory=list)  # 재추출 뒤에도 남은 실패
    dropped_rule_ids: list[str] = field(default_factory=list)  # ⑧로 버림, ④로 합쳐 없어짐
    added_rule_ids: list[str] = field(default_factory=list)  # ⑦·출력 없음으로 만든 UNSUPPORTED 규칙
    marks: list[str] = field(default_factory=list)  # 실패가 아닌 표시(④⑨⑩)

    @property
    def is_retried(self) -> bool:
        return self.attempts > 1

    @property
    def reason_counts(self) -> dict[str, int]:
        """규칙의 실패 사유별 개수."""
        counts: dict[str, int] = {}
        for rule in self.rules:
            for reason in rule.failure_reasons or []:
                counts[reason.value] = counts.get(reason.value, 0) + 1
        return counts


UNSUPPORTED_TOPIC = "OTHER_UNSUPPORTED"  # 코드로 만든 규칙이라 LLM topic_code가 없다


def validate_bundle_extraction(
    result: BundleExtraction, bundle: Bundle, index: ClauseIndex, *, notice_version_id: str
) -> BundleValidation:
    """226 추출 결과(재추출까지 끝난 것)에 재추출 없는 검증 처리를 한다."""
    report = BundleValidation(
        bundle_id=bundle.bundle_id,
        lookup_tables=list(result.lookup_tables),
        household_scopes=list(result.household_scopes),
        unextracted=list(result.unextracted),
        attempts=len(result.calls),
        failures=list(result.failures),
    )
    if result.is_output_missing:
        targets = [target for target, _ in index.list_cover_targets(bundle)]
        report.rules = _build_unsupported_rules(
            targets, bundle, index, notice_version_id, "재추출까지 출력 없음", report
        )
        return report
    ids_by_key = _invert(result.keys)
    rules = _drop_out_of_scope(result.rules, result.failures, ids_by_key, report)
    uncovered = [f.target_key for f in result.failures if f.reason == NOT_COVERED]
    rules = _move_object_failures(rules, result, ids_by_key)
    rules = [_mark_unsupported(rule) for rule in rules]
    rules = _add_job_seeker_gates(rules, report)
    rules = _merge_same_keys(rules, bundle, report)
    rules = _mark_merged_cells(rules, result.lookup_tables, bundle, index, report)
    rules = _mark_shrink(rules, result, report)
    rules += _build_unsupported_rules(
        uncovered, bundle, index, notice_version_id, "덮이지 않은 조항(⑦)", report
    )
    report.rules = rules
    return report


def _add_job_seeker_gates(rules: list[Rule], report: BundleValidation) -> list[Rule]:
    """⑪ 취업준비생·국가유공자 갈래에 `is_job_seeker`·`is_national_merit == true`가 없으면
    더한다(494·657)."""
    fixed_rules = []
    for rule in rules:
        fixed = add_job_seeker_gate(rule)
        if fixed is not None:
            report.marks.append(f"⑪ {rule.rule_id}: 취업준비생 갈래에 is_job_seeker 조건을 더함")
        rule = fixed or rule
        fixed = add_national_merit_gate(rule)
        if fixed is not None:
            report.marks.append(
                f"⑪ {rule.rule_id}: 국가유공자 갈래에 is_national_merit 조건을 더함"
            )
        fixed_rules.append(fixed or rule)
    return fixed_rules


def _invert(keys: dict[str, str]) -> dict[str, list[str]]:
    ids: dict[str, list[str]] = {}
    for object_id, key in keys.items():
        ids.setdefault(key, []).append(object_id)
    return ids


def _drop_out_of_scope(
    rules: list[Rule],
    failures: list[ObjectFailure],
    ids_by_key: dict[str, list[str]],
    report: BundleValidation,
) -> list[Rule]:
    dropped = {
        object_id
        for failure in failures
        if failure.reason == OUT_OF_SCOPE
        for object_id in ids_by_key.get(failure.target_key, [])
    }
    report.dropped_rule_ids += [r.rule_id for r in rules if r.rule_id in dropped]
    return [r for r in rules if r.rule_id not in dropped]


def _move_object_failures(
    rules: list[Rule], result: BundleExtraction, ids_by_key: dict[str, list[str]]
) -> list[Rule]:
    """값참조표·세대범위의 실패(와 만들지 못해 빠진 객체)를 그것을 쓰는 규칙에 옮긴다."""
    reasons: dict[str, set[FailureReason]] = {}
    for failure in result.failures:
        if not failure.is_code:
            continue
        for object_id in ids_by_key.get(failure.target_key, []):
            if not object_id.startswith("R-"):
                reasons.setdefault(object_id, set()).add(failure.reason)
    existing = {t.lookup_table_id for t in result.lookup_tables}
    existing |= {s.household_scope_id for s in result.household_scopes}
    moved = []
    for rule in rules:
        refs = _list_refs(rule)
        found = set().union(*(reasons.get(ref, set()) for ref in refs))
        if any(ref not in existing for ref in refs):
            found.add(FailureReason.SCHEMA_INVALID)  # 가리키는 객체를 만들지 못했다
        moved.append(_add_reasons(rule, found) if found else rule)
    return moved


def _list_refs(rule: Rule) -> set[str]:
    refs = {rule.household_scope_id} if rule.household_scope_id else set()
    tree = rule.model_dump(mode="json", by_alias=True)["condition"]
    stack: list[Any] = [tree]
    while stack:
        node = stack.pop()
        if isinstance(node, list):
            stack += node
        elif isinstance(node, dict):
            for key in ("lookup", "scope"):
                if isinstance(node.get(key), str):
                    refs.add(node[key])
            stack += list(node.values())
    return refs


def _mark_unsupported(rule: Rule) -> Rule:
    if rule.method != JudgmentMethod.UNSUPPORTED:
        return rule
    return _add_reasons(rule, {FailureReason.UNSUPPORTED})


def _merge_same_keys(rules: list[Rule], bundle: Bundle, report: BundleValidation) -> list[Rule]:
    """④ 묶음 안에서 natural_key가 같은 규칙."""
    return merge_same_rules(
        rules,
        group_prefix=f"CG-{bundle.bundle_id}",
        marks=report.marks,
        dropped_rule_ids=report.dropped_rule_ids,
        mark_label="④",
    )


def merge_same_rules(
    rules: list[Rule],
    *,
    group_prefix: str,
    marks: list[str],
    dropped_rule_ids: list[str],
    mark_label: str,
    scope_body: Mapping[str, str] | None = None,
) -> list[Rule]:
    """natural_key가 같은 규칙: 뜻(조건·기준일·효과 …)이 같으면 하나로 합치고 근거를 합친다.

    뜻이 다르면 두 해석을 모두 남기고 같은 conflict_group, certainty = NEEDS_REVIEW로 둔다(결정 63).
    다만 함께 걸어도 모순이 아니고 더 엄격해질 뿐인 두 경우는 충돌로 묶지 않는다(304).
    조건 없는 미등록 자리표시는 같은 세대범위의 엔진 규칙이 그 요건을 나타내면 버린다(653).
    `scope_body`(세대범위 id → 내용)를 주면 세대범위를 내용으로 비교한다(묶음끼리 합치기 전).
    묶음 안(④)과 공고 단위(P6b ②)가 같이 쓴다.
    """
    groups: dict[str, list[int]] = {}
    for i, rule in enumerate(rules):
        groups.setdefault(rule.natural_key, []).append(i)
    merged: dict[int, Rule] = {}
    removed: set[int] = set()
    conflict_no = 0
    for natural_key, members in groups.items():
        if len(members) < 2:
            continue
        by_meaning: dict[str, list[int]] = {}
        for i in members:
            by_meaning.setdefault(describe_rule_meaning(rules[i]), []).append(i)
        kept = []
        for same in by_meaning.values():
            first = rules[same[0]]
            for i in same[1:]:
                first = merge_rule(first, rules[i])
                removed.add(i)
                dropped_rule_ids.append(rules[i].rule_id)
            merged[same[0]] = first
            kept.append(same[0])
        if len(by_meaning) == 1:
            marks.append(f"{mark_label} {natural_key}: 같은 규칙 {len(members)}개를 하나로 합침")
            continue
        kept = _drop_covered_placeholders(kept, merged, removed, dropped_rule_ids, scope_body)
        if len(kept) == 1:
            marks.append(f"{mark_label} {natural_key}: 조건 없는 자리표시를 엔진 규칙에 합침")
            continue
        parts = [merged[i] for i in kept]
        if all(_is_no_house_rule(r) for r in parts) and _have_same_base_date(parts):
            merged[kept[0]] = _combine_no_house_rules(parts)
            for i in kept[1:]:
                removed.add(i)
                dropped_rule_ids.append(rules[i].rule_id)
            marks.append(f"{mark_label} {natural_key}: 무주택 조건 {len(parts)}개를 all로 합침")
            continue
        if _are_separate_self_checks(parts):
            marks.append(f"{mark_label} {natural_key}: 금지 자가 확인 {len(parts)}개는 충돌 아님")
            continue
        conflict_no += 1
        group = next(
            (merged[i].conflict_group for i in kept if merged[i].conflict_group),
            f"{group_prefix}-{conflict_no:02d}",
        )
        for i in kept:
            merged[i] = merged[i].model_copy(
                update={"conflict_group": group, "certainty": Certainty.NEEDS_REVIEW}
            )
        marks.append(f"{mark_label} {natural_key}: 해석 {len(by_meaning)}개 → {group}")
    return [merged.get(i, rule) for i, rule in enumerate(rules) if i not in removed]


def _drop_covered_placeholders(
    kept: list[int],
    merged: dict[int, Rule],
    removed: set[int],
    dropped_rule_ids: list[str],
    scope_body: Mapping[str, str] | None,
) -> list[int]:
    """조건 없는 미등록 자격 자리표시(늘 참, 653)를 같은 natural_key·세대범위의 엔진 규칙에 합친다.

    묶음에 기준표가 없어 요건을 못 쓴 LLM이 자리표시만 내고, 기준표가 있는 다른 묶음이 같은
    요건을 엔진 규칙으로 쓴 꼴이다(청주 다자녀 B03 소득 「70% 이하」 ↔ B05 소득표). 자리표시는 칸을
    하나도 읽지 않아 엔진 규칙보다 거르는 것이 없다. 남기면 충돌 묶음이 되어 늘 「확인 필요」다.
    근거만 엔진 규칙에 옮기고, 자리표시의 미등록 사유(UNSUPPORTED)는 옮기지 않는다.
    """
    placeholders = [i for i in kept if _is_empty_placeholder(merged[i])]
    if not placeholders:
        return kept
    engines = [i for i in kept if _is_engine_eligible(merged[i])]
    left = list(kept)
    for p in placeholders:
        scope = merged[p].household_scope_id
        target = next(
            (i for i in engines if _is_same_scope(scope, merged[i].household_scope_id, scope_body)),
            None,
        )
        if target is None:
            continue
        evidence = [*merged[target].evidence_clause_ids, *merged[p].evidence_clause_ids]
        merged[target] = merged[target].model_copy(
            update={"evidence_clause_ids": list(dict.fromkeys(evidence))}
        )
        removed.add(p)
        dropped_rule_ids.append(merged[p].rule_id)
        left.remove(p)
    return left


def _is_same_scope(
    placeholder: str | None, engine: str | None, scope_body: Mapping[str, str] | None
) -> bool:
    if placeholder is None or placeholder == engine:
        return True
    if not scope_body or engine is None:
        return False
    body = scope_body.get(placeholder)
    return body is not None and body == scope_body.get(engine)


def _is_empty_placeholder(rule: Rule) -> bool:
    condition = rule.model_dump(mode="json", by_alias=True, exclude_none=True).get("condition")
    return (
        rule.method == JudgmentMethod.UNSUPPORTED
        and rule.effect.kind == EffectKind.ELIGIBLE
        and condition == ALWAYS_TRUE
    )


def _is_engine_eligible(rule: Rule) -> bool:
    return rule.method == JudgmentMethod.ENGINE and rule.effect.kind == EffectKind.ELIGIBLE


def _is_no_house_rule(rule: Rule) -> bool:
    """본인 또는 세대범위 전원이 무주택이어야 한다는 자격 규칙인가(`all`로 합친 규칙 포함)."""
    if rule.method != JudgmentMethod.ENGINE or rule.effect.kind != EffectKind.ELIGIBLE:
        return False
    condition = rule.model_dump(mode="json", by_alias=True)["condition"]
    parts = condition["all"] if set(condition or {}) == {"all"} else [condition]
    return bool(parts) and all(_is_no_house_condition(part) for part in parts)


def _is_no_house_condition(condition: dict[str, Any] | None) -> bool:
    if not condition:
        return False
    if condition.get("quantify") == "all":
        return _is_false_compare(condition.get("where"), {"member": "owns_house"})
    return _is_false_compare(condition, {"user": "owns_house"})


def _is_false_compare(condition: dict[str, Any] | None, left: dict[str, str]) -> bool:
    if not condition or condition.get("cmp") != "==" or condition.get("left") != left:
        return False
    right = condition.get("right") or {}
    return right.get("const") is False


def _have_same_base_date(rules: list[Rule]) -> bool:
    dates = [r.model_dump(mode="json", by_alias=True)["base_date"] for r in rules]
    return all(d == dates[0] for d in dates)


def _combine_no_house_rules(parts: list[Rule]) -> Rule:
    """무주택 조건 여럿 → `all` 규칙 하나. 전원 무주택은 본인 무주택을 포함하고, 세대범위가 달라도
    모두 걸면 넓은 쪽까지 보므로 더 엄격해질 뿐이다. 잘못된 "지원 가능"이 나지 않는다.
    """
    first = parts[0]
    for other in parts[1:]:
        first = merge_rule(first, other)
    conditions: list[dict[str, Any]] = []
    for rule in parts:
        condition = rule.model_dump(mode="json", by_alias=True)["condition"]
        for part in condition["all"] if set(condition) == {"all"} else [condition]:
            if part not in conditions:
                conditions.append(part)
    data = first.model_dump(mode="json", by_alias=True) | {
        "condition": {"all": conditions} if len(conditions) > 1 else conditions[0],
        "household_scope_id": next(
            (r.household_scope_id for r in parts if r.household_scope_id), None
        ),
        "conflict_group": None,
    }
    if any(r.certainty == Certainty.NEEDS_REVIEW for r in parts):
        data["certainty"] = Certainty.NEEDS_REVIEW
    return Rule.model_validate(data)


def _are_separate_self_checks(rules: list[Rule]) -> bool:
    """자가 확인 규칙들이고 금지 효과가 끼어 있으면 충돌이 아니라 각각 묻는 요건이다.

    "외국인입니까?"(금지)와 "외국인이 아니거나 재외국민입니까?"(자격), 본인·배우자 금지처럼
    같은 topic이어도 모두 AND라 함께 걸 수 있다. 하나를 버리면 다른 사실을 지워 잘못된
    "지원 가능"이 날 수 있어 버리지 않는다. 금지가 없는 자격끼리는 대안일 수 있어 그대로 충돌이다.
    """
    return all(r.method == JudgmentMethod.SELF_CHECK for r in rules) and any(
        r.effect.kind in _BLOCKING_EFFECTS for r in rules
    )


def describe_rule_meaning(rule: Rule) -> str:
    """규칙의 뜻(조건·기준일·효과·세대범위·방식·단계)을 비교용 문자열로."""
    dumped = rule.model_dump(mode="json", by_alias=True)
    keys = (
        "condition",
        "base_date",
        "effect",
        "household_scope_id",
        "method",
        "stage",
        "self_check_question",  # 조건식이 없는 본인확인 규칙은 질문이 뜻이다(229)
    )
    return json.dumps({k: dumped[k] for k in keys}, sort_keys=True, ensure_ascii=False)


def merge_rule(first: Rule, other: Rule) -> Rule:
    """같은 뜻의 규칙 둘을 하나로: 앞 규칙을 남기고 근거·실패 사유를 합친다."""
    evidence = list(dict.fromkeys([*first.evidence_clause_ids, *other.evidence_clause_ids]))
    merged = first.model_copy(update={"evidence_clause_ids": evidence})
    reasons = set(first.failure_reasons or []) | set(other.failure_reasons or [])
    return _add_reasons(merged, reasons) if reasons else merged


def _mark_merged_cells(
    rules: list[Rule],
    tables: list[LookupTable],
    bundle: Bundle,
    index: ClauseIndex,
    report: BundleValidation,
) -> list[Rule]:
    """⑨ 숫자만 있는 표 칸에 숫자가 둘 이상이고 같은 열 다른 숫자 칸은 모두 하나인 행(150)."""
    table_ids = {
        index.clauses[i].parent_clause_id or i for i in bundle.evidence_ids if i in index.clauses
    }
    merged_rows: set[str] = set()
    merged_tables: set[str] = set()
    for table_id in table_ids:
        rows = _find_merged_rows(index, table_id)
        if rows:
            merged_rows |= rows
            merged_tables.add(table_id)
    if not merged_rows:
        return rules
    lookup_from = {t.lookup_table_id for t in tables if set(t.source_clause_ids) & merged_tables}
    marked = []
    for rule in rules:
        hits = set(rule.evidence_clause_ids) & merged_rows
        if (hits or _list_refs(rule) & lookup_from) and rule.certainty != Certainty.NEEDS_REVIEW:
            rule = rule.model_copy(update={"certainty": Certainty.NEEDS_REVIEW})
            report.marks.append(f"⑨ {rule.rule_id}: 뭉친 표 칸 {sorted(hits) or '(값참조표)'}")
        marked.append(rule)
    return marked


def _find_merged_rows(index: ClauseIndex, table_id: str) -> set[str]:
    rows = index.list_rows(table_id)
    cells = {r: index.extras[r].row_cells or [] for r in rows}
    width = max((len(c) for c in cells.values()), default=0)
    merged: set[str] = set()
    for col in range(width):
        counts = {
            r: len(_CELL_NUMBER.findall(c[col]))
            for r, c in cells.items()
            if col < len(c) and _CELL_NUMBER.search(c[col]) and _NUMERIC_CELL.match(c[col].strip())
        }
        many = {r for r, n in counts.items() if n >= 2}
        single = [r for r, n in counts.items() if n == 1]
        if many and single and len(many) + len(single) == len(counts):
            merged |= many
    return merged


def _mark_shrink(
    rules: list[Rule], result: BundleExtraction, report: BundleValidation
) -> list[Rule]:
    """⑩ 재추출 뒤 규칙 수가 1차보다 크게 줄었으면 그 묶음 규칙을 모두 NEEDS_REVIEW로."""
    first = result.calls[0].rule_count if result.calls else None
    final = len(result.rules)
    if (
        len(result.calls) < 2
        or not first
        or first < SHRINK_MIN_RULES
        or final >= first * SHRINK_RATIO
    ):
        return rules
    report.marks.append(f"⑩ 재추출 뒤 규칙 {first}개 → {final}개")
    return [r.model_copy(update={"certainty": Certainty.NEEDS_REVIEW}) for r in rules]


def _build_unsupported_rules(
    clause_ids: Iterable[str],
    bundle: Bundle,
    index: ClauseIndex,
    notice_version_id: str,
    why: str,
    report: BundleValidation,
) -> list[Rule]:
    prefix = bundle.clause_ids[0].split("-")[1] if bundle.clause_ids else "x"
    built = []
    for n, clause_id in enumerate(dict.fromkeys(clause_ids), 1):
        text = " ".join(index.clauses[clause_id].text.split())
        rule = Rule(
            rule_id=f"R-{prefix}-{bundle.bundle_id}-U{n:02d}",
            notice_version_id=notice_version_id,
            evidence_clause_ids=[clause_id],
            stage=RuleStage.APPLY,
            subject_label=text[:40],
            condition=ALWAYS_TRUE,
            base_date={"notice": "notice_date"},
            effect={"kind": EffectKind.OTHER},
            grade=Grade.REQUIRED,
            method=JudgmentMethod.UNSUPPORTED,
            certainty=Certainty.NEEDS_REVIEW,
            fact_source=FactSource.USER_INPUT,
            validation_status=ValidationStatus.UNRESOLVED,
            failure_reasons=[FailureReason.UNSUPPORTED],
            source_order=900 + n,
            source_label=f"{why}: {text[:160]}",
            topic_code=UNSUPPORTED_TOPIC,
            natural_key=f"UNSUPPORTED|{clause_id}",
        )
        built.append(rule)
        report.added_rule_ids.append(rule.rule_id)
    return built


def _add_reasons(rule: Rule, reasons: set[FailureReason]) -> Rule:
    combined = sorted(set(rule.failure_reasons or []) | reasons)
    return rule.model_copy(
        update={"validation_status": ValidationStatus.UNRESOLVED, "failure_reasons": combined}
    )

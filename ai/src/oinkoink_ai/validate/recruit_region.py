"""「거주하는 모집권역」 조건을 거주 시·도 규칙으로 바꾼다(S15P31A303-870). LLM을 부르지 않는다.

LH 든든전세주택 공고는 「주민등록표등본상 거주하고 있는 모집권역에 한하여 신청 가능」이라고 쓰고
권역을 「모집권역 구분 : ❶ 서울·인천·경기 ❷ 대전·세종·충남 … ❻ 대구·경북 …」으로 적는다.
추출은 이 조건을 칸 없는 자리표시(`NO_COLUMN|거주지가 신청 주택의 모집권역에 속함`)의
미등록 규칙으로 두거나(대구경북 20923), 공급신청서 「거주지 이외 지역에 신청할 경우 무효」를
모집단위 자치구 비교로 뽑았다(20929). 그러면 권역 안 거주자도 「확인 필요」다.

공고 권역은 주택 주소의 시·도로 정한다(모집단위 시·도 칸은 대부분 비어 있다). 주택 시·도가 모두
권역 묶음 하나에 들 때만, 그리고 공고에 권역 제한 문장이 있고 제한 완화 문장이 없을 때만 바꾼다.
- 근거·출처가 모집권역인 미등록 자격 규칙 → `residence_sido in [권역 시·도]`(엔진). 같은 경로에
  같은 조건의 엔진 자격 규칙이 이미 있으면 버린다.
- 「거주지 (모집권역) 이외 지역에 신청 … 무효」 막는 규칙(무효·신청 불가) →
  `not (residence_sido in [권역 시·도])`(엔진).
"""

from __future__ import annotations

import re
from collections.abc import Mapping, Sequence
from dataclasses import dataclass, field
from typing import Any

from oinkoink_ai.extract.unit_locations import SIDO_FULL_NAMES
from oinkoink_ai.schema.codes import (
    Certainty,
    EffectKind,
    FactSource,
    JudgmentMethod,
    ValidationStatus,
)
from oinkoink_ai.schema.models import House, Rule

# 권역 묶음 항목: 동그라미 숫자 뒤 「서울·인천·경기」, 다음 동그라미 숫자나 줄 끝까지. 낱말이 모두
# 시·도 이름일 때만 묶음이다(「❶ 서울특별시 거주자」 같은 다른 목록은 걸리지 않는다)
_GROUP_ITEM = re.compile(r"[❶-❿]\s*([가-힣]+(?:\s*[·ㆍ,]\s*[가-힣]+)*)(?=\s*[❶-❿]|\s*$)", re.M)
_GROUP_SPLIT = re.compile(r"\s*[·ㆍ,]\s*")
_RESTRICTED = re.compile(r"거주(?:하고\s*있는|하는)\s*모집\s*권역에\s*한하여")
_RELAXED = re.compile(
    r"모집\s*권역\s*(?:구분\s*)?(?:없이|제한\s*(?:없이|완화|을\s*완화))|권역\s*구분\s*없이"
)
_REGION = re.compile(r"모집\s*권역")
_OUTSIDE = re.compile(r"거주지\s*(?:모집\s*권역\s*)?(?:이외|외)\s*지역에?\s*신청")
_BLOCKING = (EffectKind.VOID, EffectKind.CANNOT_APPLY)
_NO_COLUMN = "NO_COLUMN|"


@dataclass
class RecruitRegionAlignment:
    rules: list[Rule]
    marks: list[str] = field(default_factory=list)


def align_recruit_regions(
    rules: Sequence[Rule], houses: Sequence[House], clause_texts: Mapping[str, str]
) -> RecruitRegionAlignment:
    """권역 제한 공고의 모집권역 규칙을 거주 시·도 규칙으로 바꾼다. 해당하지 않으면 그대로 둔다."""
    result = RecruitRegionAlignment(rules=list(rules))
    texts = list(clause_texts.values())
    if not any(_RESTRICTED.search(t) for t in texts) or any(_RELAXED.search(t) for t in texts):
        return result
    region = find_notice_region(texts, houses)
    if region is None:
        result.marks.append("870 모집권역: 주택 주소로 권역 하나를 정하지 못해 그대로 둠")
        return result
    inside = {"in": {"user": "residence_sido"}, "set": list(region)}
    outside = {"not": inside}
    engine_eligible = {
        (r.apply_track_id, _condition_key(r.condition))
        for r in rules
        if r.method == JudgmentMethod.ENGINE and r.effect.kind == EffectKind.ELIGIBLE
    }
    result.rules = []
    for rule in rules:
        evidence = " ".join(clause_texts.get(i, "") for i in rule.evidence_clause_ids)
        labels = f"{rule.source_label or ''} {rule.subject_label or ''}"
        if _is_region_placeholder(rule, evidence, labels):
            if (rule.apply_track_id, _condition_key(inside)) in engine_eligible:
                result.marks.append(
                    f"870 {rule.rule_id}: 같은 권역 엔진 규칙이 있어 미등록 규칙을 버림"
                )
                continue
            rule = _rewrite(rule, inside)
            result.marks.append(f"870 {rule.rule_id}: 모집권역 → 거주 시·도 {'·'.join(region)}")
        elif rule.effect.kind in _BLOCKING and _OUTSIDE.search(f"{evidence} {labels}"):
            rule = _rewrite(rule, outside)
            result.marks.append(
                f"870 {rule.rule_id}: 권역 밖 신청 무효 → 거주 시·도 {'·'.join(region)} 밖"
            )
        result.rules.append(rule)
    return result


def find_notice_region(texts: Sequence[str], houses: Sequence[House]) -> tuple[str, ...] | None:
    """주택 시·도가 모두 든 권역 묶음의 시·도(정식 이름, 원문 순서). 정하지 못하면 None."""
    groups = _list_region_groups(texts)
    sidos = {_read_sido(h.address) for h in houses}
    if not groups or not sidos or None in sidos:
        return None
    found = {group for group in groups if sidos <= set(group)}
    # 같은 시·도가 다른 묶음에 들면(원문 묶음끼리 어긋남) 정하지 않는다
    if len(found) != 1 or any(set(g) & sidos for g in groups - found):
        return None
    return found.pop()


def _list_region_groups(texts: Sequence[str]) -> set[tuple[str, ...]]:
    groups: set[tuple[str, ...]] = set()
    for text in texts:
        for match in _GROUP_ITEM.finditer(text):
            names = [SIDO_FULL_NAMES.get(n) for n in _GROUP_SPLIT.split(match.group(1).strip())]
            if names and all(names):
                groups.add(tuple(dict.fromkeys(n for n in names if n)))
    return groups


def _read_sido(address: str) -> str | None:
    words = address.split()
    return SIDO_FULL_NAMES.get(words[0]) if words else None


def _is_region_placeholder(rule: Rule, evidence: str, labels: str) -> bool:
    if rule.effect.kind != EffectKind.ELIGIBLE or rule.condition is None:
        return False
    placeholder = rule.method == JudgmentMethod.UNSUPPORTED or _NO_COLUMN in _condition_key(
        rule.condition
    )
    return placeholder and bool(_REGION.search(f"{evidence} {labels}"))


def _rewrite(rule: Rule, condition: dict[str, Any]) -> Rule:
    data = rule.model_dump(mode="json", by_alias=True)
    data.update(
        condition=condition,
        method=JudgmentMethod.ENGINE.value,
        fact_source=FactSource.PUBLIC_RECORD.value,
        validation_status=ValidationStatus.PASSED.value,
        failure_reasons=None,
    )
    if rule.conflict_group is None:
        data["certainty"] = Certainty.CONFIRMED.value
    return Rule.model_validate(data)


def _condition_key(condition: Any) -> str:
    if condition is None:
        return ""
    if hasattr(condition, "model_dump_json"):
        condition = condition.model_dump(mode="json", by_alias=True, exclude_none=True)
    return repr(_sort_sets(condition))


def _sort_sets(node: Any) -> Any:
    if isinstance(node, dict):
        return {
            k: (sorted(v) if k == "set" and isinstance(v, list) else _sort_sets(v))
            for k, v in node.items()
        }
    if isinstance(node, list):
        return [_sort_sets(v) for v in node]
    return node

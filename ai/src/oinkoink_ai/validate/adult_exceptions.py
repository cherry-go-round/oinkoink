"""성년 요건의 예외를 원문대로 맞춘다(S15P31A303-872). 코드이고 LLM을 부르지 않는다.

성년 규칙은 「만 19세 이상, 또는 (세대주이고 미성년 세대주 예외 유형)」 꼴이다.

- 계층 예외: 행복주택은 「단, 대학생, 청년, 예비신혼부부, 한부모가족은 성년자가 아닌 경우에도
  신청 가능」이라고 쓴다. 그런데 그 계층 경로나 공통에 성년 규칙이 붙어, 미성년 대학생 등이
  「지원 불가」가 됐다(LH 887·904, GH 839 등). 예외 계층 경로의 성년 규칙은 빼고, 공통 성년 규칙은
  예외가 아닌 경로마다 복제로 바꾼다. 신혼부부·한부모가족 경로는 예비신혼부부와 (경로 이름에
  한부모가 있으면) 한부모가족이 모두 예외일 때만 예외로 본다. 혼인한 신혼부부는 민법상 성년이다.
  한쪽만 예외면 미성년이 잘못 「지원 가능」이 될 수 있어 둔다.
- 미성년 세대주 예외 유형: 지시 645-v1 전에 뽑힌 규칙은 예외를 「자녀 있음」(`has_children`) 하나로
  썼다. 근거 원문에 형제자매 부양·외국인 부모 한부모가족이 있으면 빠진다. 예외 갈래를
  `minor_head_exception_type in [근거 원문의 유형]`으로 바꾸고, 표준 꼴에 빠진 유형은 더한다.
"""

from __future__ import annotations

import re
from collections.abc import Iterable, Mapping, Sequence
from dataclasses import dataclass, field
from typing import Any

from oinkoink_ai.schema.codes import ApplicantType, EffectKind
from oinkoink_ai.schema.models import ApplyTrack, Rule
from oinkoink_ai.validate.notice_finish import COMMON

_BLANK = re.compile(r"\s+")
# 「단, 대학생, 청년, 예비신혼부부, 한부모가족은 성년자가 아닌 경우에도」(공백을 지운 글에서 찾는다)
_TIER_SENTENCE = re.compile(r"단,?([^.。]{2,60}?)(?:은|는)성년자가아(?:닌경우에도|니어도)")
# 「형제자매」·「형제·자매」·「형제, 자매」
_SIBLINGS = re.compile(r"형제[·ㆍ,]?자매")
_TYPE_ORDER = ("HAS_CHILD", "SUPPORTS_SIBLINGS", "FOREIGN_PARENT_SINGLE_PARENT")
_ADULT_AGE = 19


@dataclass
class AdultExceptionAlignment:
    rules: list[Rule]
    marks: list[str] = field(default_factory=list)


def align_adult_exceptions(
    rules: Sequence[Rule], tracks: Sequence[ApplyTrack], clause_texts: Mapping[str, str]
) -> AdultExceptionAlignment:
    """성년 규칙의 계층 예외와 미성년 세대주 예외 유형을 원문대로 맞춘다. 해당 없으면 그대로."""
    result = AdultExceptionAlignment(rules=[])
    squashed = {cid: _BLANK.sub("", text) for cid, text in clause_texts.items()}
    tiers = find_exempt_tiers(squashed.values())
    exempt = {t.apply_track_id for t in tracks if tiers and _is_exempt_track(t, tiers)}
    for rule in rules:
        if not is_adult_rule(rule):
            result.rules.append(rule)
            continue
        evidence = "".join(squashed.get(i, "") for i in rule.evidence_clause_ids)
        rule = _align_exception_types(rule, evidence, result.marks)
        # 계층 갈래(is_engaged·is_single_parent 등)를 이미 조건에 담은 규칙은 그대로 둔다(963·21052)
        if not exempt or _has_tier_alternatives(rule):
            result.rules.append(rule)
        elif rule.apply_track_id in exempt:
            result.marks.append(
                f"872 {rule.rule_id}: 성년 예외 계층({tiers}) 경로라 성년 규칙을 뺌"
            )
        elif rule.apply_track_id is None:
            copies = _copy_to_tracks(rule, [t for t in tracks if t.apply_track_id not in exempt])
            result.rules += copies
            if not copies:
                result.marks.append(
                    f"872 {rule.rule_id}: 모든 경로가 성년 예외 계층({tiers})이라 뺌"
                )
                continue
            result.marks.append(
                f"872 {rule.rule_id}: 공통 성년 규칙을 예외 계층({tiers}) 밖 경로"
                f" {len(copies)}개로 복제"
            )
        else:
            result.rules.append(rule)
    return result


def find_exempt_tiers(squashed_texts: Iterable[str]) -> str:
    """「단, … 은 성년자가 아닌 경우에도」의 계층 글(공백 없음). 없으면 빈 글."""
    for text in squashed_texts:
        match = _TIER_SENTENCE.search(text)
        if match:
            return match.group(1)
    return ""


def is_adult_rule(rule: Rule) -> bool:
    """「만 19세 이상, 또는 (세대주이고 예외 유형·자녀 있음)」 꼴의 자격 규칙인지."""
    if rule.effect.kind != EffectKind.ELIGIBLE or rule.condition is None:
        return False
    return _find_minor_branch(_dump(rule)) is not None


def _has_tier_alternatives(rule: Rule) -> bool:
    """맨 위 any에 나이·세대주 예외 말고 다른 갈래가 더 있는지."""
    return len(_dump(rule)["condition"]["any"]) > 2


def _is_exempt_track(track: ApplyTrack, tiers: str) -> bool:
    kind = track.applicant_type
    if kind == ApplicantType.STUDENT:
        return "대학생" in tiers
    if kind == ApplicantType.YOUTH:
        return "청년" in tiers
    if kind == ApplicantType.SINGLE_PARENT:
        return "한부모" in tiers
    if kind == ApplicantType.NEWLYWED:
        single_parent_ok = "한부모" not in track.source_label or "한부모" in tiers
        return "예비신혼" in tiers and single_parent_ok
    return False


def _copy_to_tracks(rule: Rule, tracks: Sequence[ApplyTrack]) -> list[Rule]:
    rest = rule.natural_key.removeprefix(f"{COMMON}|")
    return [
        rule.model_copy(
            update={
                "rule_id": f"{rule.rule_id}-A{n}",
                "apply_track_id": t.apply_track_id,
                "natural_key": f"{t.natural_key}|{rest}",
            }
        )
        for n, t in enumerate(tracks, 1)
    ]


def _align_exception_types(rule: Rule, evidence: str, marks: list[str]) -> Rule:
    """예외 갈래를 `minor_head_exception_type in [근거 원문의 유형]`으로 맞춘다."""
    data = _dump(rule)
    branch = _find_minor_branch(data)
    if branch is None:
        return rule
    items = branch["all"]
    index, node = next(
        (i, n) for i, n in enumerate(items) if _is_has_children(n) or _is_exception_in(n)
    )
    present = set(node["set"]) if _is_exception_in(node) else {"HAS_CHILD"}
    found = set(present)
    if _SIBLINGS.search(evidence):
        found.add("SUPPORTS_SIBLINGS")
    if "외국인" in evidence and "한부모" in evidence:
        found.add("FOREIGN_PARENT_SINGLE_PARENT")
    if found == present and _is_exception_in(node):
        return rule
    types = [t for t in _TYPE_ORDER if t in found]
    items[index] = {"in": {"user": "minor_head_exception_type"}, "set": types}
    marks.append(f"872 {rule.rule_id}: 미성년 세대주 예외 → {'·'.join(types)}")
    return Rule.model_validate(_with_condition(rule, data["condition"]))


def _find_minor_branch(data: dict[str, Any]) -> dict[str, Any] | None:
    """조건 맨 위 any의 「세대주이고 예외 유형·자녀 있음」 갈래. 성년 규칙 꼴이 아니면 None."""
    condition = data.get("condition")
    if not isinstance(condition, dict) or not isinstance(condition.get("any"), list):
        return None
    options = condition["any"]
    if not any(_is_adult_age(o) for o in options):
        return None
    for option in options:
        items = option.get("all") if isinstance(option, dict) else None
        if not isinstance(items, list):
            continue
        has_head = any(_is_true(n, "is_household_head") for n in items)
        has_exception = any(_is_has_children(n) or _is_exception_in(n) for n in items)
        if has_head and has_exception:
            return option
    return None


def _is_adult_age(node: Any) -> bool:
    if not isinstance(node, dict) or node.get("cmp") != ">=":
        return False
    left, right = node.get("left") or {}, node.get("right") or {}
    diff = left.get("date_diff") if isinstance(left, dict) else None
    return (
        isinstance(diff, dict)
        and diff.get("from") == {"user": "birth_date"}
        and isinstance(right, dict)
        and right.get("const") == _ADULT_AGE
    )


def _is_true(node: Any, column: str) -> bool:
    return (
        isinstance(node, dict)
        and node.get("cmp") == "=="
        and node.get("left") == {"user": column}
        and isinstance(node.get("right"), dict)
        and node["right"].get("const") is True
    )


def _is_has_children(node: Any) -> bool:
    return _is_true(node, "has_children")


def _is_exception_in(node: Any) -> bool:
    return (
        isinstance(node, dict)
        and node.get("in") == {"user": "minor_head_exception_type"}
        and isinstance(node.get("set"), list)
    )


def _dump(rule: Rule) -> dict[str, Any]:
    return rule.model_dump(mode="json", by_alias=True, exclude_none=True)


def _with_condition(rule: Rule, condition: dict[str, Any]) -> dict[str, Any]:
    data = rule.model_dump(mode="json", by_alias=True)
    data["condition"] = condition
    return data

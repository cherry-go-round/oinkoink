"""자격 규칙의 값 오류를 원문대로 맞춘다(S15P31A303-874·875·876). LLM을 부르지 않는다.

- 소득 갈래: 원문이 「세대구성원 전원」 합산뿐인데 소득·자산 규칙에 「세대주면 세대 합산,
  세대원이면 본인 값(1인 기준)」 갈래가 붙었다(국민임대 21059·21061·21071 등). 그러면 세대원
  신청자는 세대 소득이 넘쳐도 「지원 가능」이 될 수 있다. 근거 조항에 세대원 본인 기준
  문구가 없으면 갈래를 세대 합산 비교 하나로 바꾼다.
- 무주택 완화: 원문이 「소형·저가주택은 무주택으로 간주」·「해당지역에 주택이 없으면 허용」처럼
  완화하는데 무주택 규칙은 `owns_house == false`뿐이라 소형·저가주택 소유자가 「지원 불가」가
  됐다(양산 21094 등). 물을 칸이 없으니 조건을 `any`[원래 조건, 완화 자리표시]로 바꿔 주택
  소유자를 「확인 필요」로 둔다. 미등록(UNSUPPORTED)으로 두면 엔진이 무주택자까지 「확인 필요」로
  덮으므로 ENGINE 그대로 둔다(자리표시는 판정 불가 값이라 any에서는 충족이 이긴다).
  완화를 이미 「무주택이거나 완화 자리표시」 미등록 규칙으로 따로 뽑았으면(21018·21115)
  그 규칙도 ENGINE으로 둔다.
- 결격 누락: 「불법양도·전대 적발 후 4년 미경과」·「기계약자(세대원·배우자 포함) 신청 불가」
  문장이 있는데 그 결격 칸 규칙이 없으면(지시 860 전에 뽑힌 공고) 경로마다 결격 규칙을 더한다.
  결격 칸은 엔진이 「직접 확인할 사항」으로 보여 준다.
- 0 하한(875): 소득·자산·자동차 칸 하나를 `>= 0`과만 비교하는 자격 규칙은 늘 참이다. 원문
  「소득 요건 완화: 150% 이하」를 칸 없이 옮긴 규칙(국민임대 932)처럼 화면에 「소득 월 0만 원
  이상」이 나오고 미등록이면 모두 「확인 필요」가 되므로 뺀다.
- 주민등록 방향(876): 「주민등록 말소·거주불명이면 신청 불가」를 `is_resident_registration_active
  == true`로 뒤집어 뽑았다(든든전세 918 등). 칸 뜻은 「주민등록 유지」라 이 꼴은 늘 거꾸로이므로
  `== false`로 바꾼다.
"""

from __future__ import annotations

import copy
import json
import re
from collections.abc import Iterable, Mapping, Sequence
from dataclasses import dataclass, field
from itertools import chain, count
from typing import Any

from oinkoink_ai.schema.codes import Certainty, EffectKind, JudgmentMethod
from oinkoink_ai.schema.models import ApplyTrack, Rule

_BLANK = re.compile(r"\s+")
_NO_COLUMN = "NO_COLUMN|"
# 근거가 세대 전체 합산이라는 문구와, 세대원이면 본인 기준이라는 문구(공백을 지운 글)
_WHOLE_HOUSEHOLD = re.compile(r"세대구성원전원|세대구성원전체|해당세대\(")
_SELF_BASIS = re.compile(
    r"세대원인경우|세대원이거나|본인기준|본인에한하여|본인만해당|세대원인청년|예외가적용"
)
_APPLICANT_VALUE = re.compile(r"^applicant_(monthly_income|total_assets|car_value)$")
_RESIDENT_ACTIVE = {"user": "is_resident_registration_active"}
_AMOUNT_VALUE = re.compile(r"(?:^|_)(?:monthly_income|total_assets|car_value)$")
_RELAX = re.compile(
    r"소형[·ㆍ・]?저가주택[^.。]{0,12}?(?:무주택으로간주|허용)"
    r"|외(?:의)?(?:지역)?주택은(?:모두)?무주택으로간주"
)


@dataclass(frozen=True)
class _Disqualify:
    column: str
    pattern: re.Pattern[str]
    topic: str
    label: str
    subject: str


_DISQUALIFY = (
    _Disqualify(
        column="household_has_illegal_sublease_within4_years",
        pattern=re.compile(
            r"불법양도[·ㆍ・]?전대(?:행위)?로적발된후4년"
            r"|불법(?:양도[·ㆍ・]?)?전대자(?:입주자격제한|재입주금지)"
        ),
        topic="OTHER_SUBLEASE",
        label="불법전대자 입주자격 제한",
        subject="불법양도·전대 적발 후 4년 미경과 세대구성원이 있으면 신청 불가",
    ),
    _Disqualify(
        column="is_currently_public_rental_tenant",
        pattern=re.compile(
            r"기계약자(?:및그세대원|및배우자|\(배우자포함\))[^.。]{0,40}?"
            r"(?:신청|청약|계약체결)(?:할수없|불가|하실수없|이불가)"
        ),
        topic="CONTRACT_HISTORY",
        label="기계약자 신청 제한",
        subject="기계약자(세대원·배우자 포함)는 신청 불가",
    ),
)


@dataclass
class EligibilityAlignment:
    rules: list[Rule]
    marks: list[str] = field(default_factory=list)


def align_eligibility_rules(
    rules: Sequence[Rule], tracks: Sequence[ApplyTrack], clause_texts: Mapping[str, str]
) -> EligibilityAlignment:
    """소득 갈래·무주택 완화·결격 누락·0 하한·주민등록 방향을 원문대로 맞춘다. 해당 없으면 둔다."""
    result = EligibilityAlignment(rules=[])
    squashed = {cid: _BLANK.sub("", text) for cid, text in clause_texts.items()}
    relax = next((m.group() for t in squashed.values() for m in [_RELAX.search(t)] if m), None)
    for rule in rules:
        if _is_zero_floor(rule):
            result.marks.append(f"875 {rule.rule_id}: 금액 칸 0 이상 비교뿐이라 늘 참인 규칙을 뺌")
            continue
        rule = _align_resident_registration(rule, result.marks)
        evidence = "".join(squashed.get(i, "") for i in rule.evidence_clause_ids)
        rule = _align_income_branch(rule, evidence, result.marks)
        if relax:
            rule = _align_homeless_relax(rule, relax, result.marks)
        result.rules.append(rule)
    for item in _DISQUALIFY:
        result.rules += _add_disqualify(result.rules, tracks, squashed, item, result.marks)
    return result


# ---- 0 하한 ----------------------------------------------------------------------


def _is_zero_floor(rule: Rule) -> bool:
    """조건이 금액 칸 하나를 0 이상(`>= 0`·`> 음수`)과 비교하는 것뿐인 자격 규칙."""
    if rule.effect.kind != EffectKind.ELIGIBLE or rule.condition is None:
        return False
    node = _dump_condition(rule)
    left, right = node.get("left"), node.get("right")
    if not isinstance(left, dict) or not isinstance(right, dict):
        return False
    name = left.get("user") or left.get("member")
    value = right.get("const")
    if not isinstance(name, str) or not _AMOUNT_VALUE.search(name):
        return False
    if isinstance(value, bool) or not isinstance(value, int | float):
        return False
    return (node.get("cmp") == ">=" and value <= 0) or (node.get("cmp") == ">" and value < 0)


# ---- 주민등록 방향 ------------------------------------------------------------------


def _align_resident_registration(rule: Rule, marks: list[str]) -> Rule:
    """신청 불가 규칙의 `is_resident_registration_active == true`(유지면 불가)를 뒤집는다."""
    if rule.effect.kind != EffectKind.CANNOT_APPLY or rule.condition is None:
        return rule
    node = _dump_condition(rule)
    if node != {"cmp": "==", "left": _RESIDENT_ACTIVE, "right": {"const": True}}:
        return rule
    marks.append(f"876 {rule.rule_id}: 주민등록 말소·거주불명이면 불가라 == false로 뒤집음")
    return _with_condition(rule, node | {"right": {"const": False}})


# ---- 소득 갈래 --------------------------------------------------------------------


def _align_income_branch(rule: Rule, evidence: str, marks: list[str]) -> Rule:
    if rule.condition is None or not _WHOLE_HOUSEHOLD.search(evidence):
        return rule
    if _SELF_BASIS.search(evidence):
        return rule
    condition = _dump_condition(rule)
    merged = _merge_head_branches(condition)
    if merged == condition:
        return rule
    marks.append(f"874 {rule.rule_id}: 원문이 세대구성원 전원 합산이라 세대원 본인 갈래를 뺌")
    return _with_condition(rule, merged)


def _merge_head_branches(node: Any) -> Any:
    """`any`[세대주 + 세대 합산, 세대원 + 본인 값]을 세대 합산 비교로 바꾼다(아래까지 찾는다)."""
    if isinstance(node, list):
        return [_merge_head_branches(n) for n in node]
    if not isinstance(node, dict):
        return node
    merged = _get_household_branch(node)
    if merged is not None:
        return merged
    return {k: _merge_head_branches(v) for k, v in node.items()}


def _get_household_branch(node: dict[str, Any]) -> Any:
    options = node.get("any")
    if not isinstance(options, list) or len(options) != 2:
        return None
    items = [o.get("all") if isinstance(o, dict) else None for o in options]
    if not all(isinstance(i, list) for i in items):
        return None
    head = next((i for i in items if any(_is_head(n, True) for n in i)), None)
    member = next((i for i in items if any(_is_head(n, False) for n in i)), None)
    if head is None or member is None or not _reads_applicant_value(member):
        return None
    rest = [n for n in head if not _is_head(n, True)]
    if not rest:
        return None
    return rest[0] if len(rest) == 1 else {"all": rest}


def _is_head(node: Any, value: bool) -> bool:
    return (
        isinstance(node, dict)
        and node.get("cmp") == "=="
        and node.get("left") == {"user": "is_household_head"}
        and node.get("right") == {"const": value}
    )


def _reads_applicant_value(node: Any) -> bool:
    if isinstance(node, list):
        return any(_reads_applicant_value(n) for n in node)
    if not isinstance(node, dict):
        return False
    name = node.get("user")
    if isinstance(name, str) and _APPLICANT_VALUE.match(name):
        return True
    return any(_reads_applicant_value(v) for v in node.values())


# ---- 무주택 완화 ------------------------------------------------------------------


def _align_homeless_relax(rule: Rule, relax: str, marks: list[str]) -> Rule:
    if rule.effect.kind != EffectKind.ELIGIBLE or rule.condition is None:
        return rule
    condition = _dump_condition(rule)
    leaves = _list_leaves(condition)
    homeless = [n for n in leaves if _is_homeless(n)]
    placeholders = [n for n in leaves if _is_placeholder(n)]
    if not homeless or len(homeless) + len(placeholders) != len(leaves):
        return rule
    if rule.method == JudgmentMethod.UNSUPPORTED and placeholders and "any" in condition:
        # 완화를 따로 뽑은 규칙(21018·21115): 이미 「무주택이거나 완화」 꼴이라 판정하게 둔다
        marks.append(
            f"874 {rule.rule_id}: 무주택 완화 규칙을 미등록에서 판정으로(주택 소유자만 확인 필요)"
        )
        return rule.model_copy(
            update={"method": JudgmentMethod.ENGINE, "certainty": Certainty.CONFIRMED}
        )
    if rule.method != JudgmentMethod.ENGINE or placeholders:
        return rule
    placeholder = {
        "cmp": "==",
        "left": {"user": f"{_NO_COLUMN}무주택 요건 완화: {relax}"},
        "right": {"const": True},
    }
    marks.append(f"874 {rule.rule_id}: 무주택 요건 완화({relax})라 주택 소유자는 확인 필요로")
    return _with_condition(rule, {"any": [condition, placeholder]})


def _list_leaves(node: Any) -> list[dict[str, Any]]:
    """비교·포함 노드 목록. quantify는 where 안을 본다."""
    if isinstance(node, list):
        return [leaf for n in node for leaf in _list_leaves(n)]
    if not isinstance(node, dict):
        return []
    if "cmp" in node or "in" in node:
        return [node]
    for key in ("all", "any"):
        if key in node:
            return _list_leaves(node[key])
    if "quantify" in node:
        return _list_leaves(node.get("where"))
    return [node]


def _is_homeless(node: dict[str, Any]) -> bool:
    left = node.get("left")
    return (
        node.get("cmp") == "=="
        and left in ({"user": "owns_house"}, {"member": "owns_house"})
        and node.get("right") == {"const": False}
    )


def _is_placeholder(node: dict[str, Any]) -> bool:
    left = node.get("left")
    name = left.get("user") if isinstance(left, dict) else None
    return isinstance(name, str) and name.startswith(_NO_COLUMN)


# ---- 결격 누락 --------------------------------------------------------------------


def _add_disqualify(
    rules: Sequence[Rule],
    tracks: Sequence[ApplyTrack],
    squashed: Mapping[str, str],
    item: _Disqualify,
    marks: list[str],
) -> list[Rule]:
    if not rules or not tracks or any(_reads_column(r, item.column) for r in rules):
        return []
    clause_id = next((cid for cid, text in squashed.items() if item.pattern.search(text)), None)
    if clause_id is None:
        return []
    template = rules[0]
    prefix = template.rule_id.split("-")[1]
    taken_ids = {r.rule_id for r in rules}
    taken_keys = {r.natural_key for r in rules}
    order = max(r.source_order for r in rules)
    added: list[Rule] = []
    for track in tracks:
        rule_id = _pick_free((f"R-{prefix}-E{n:02d}" for n in count(1)), taken_ids)
        base_key = f"{track.natural_key}|-|APPLY|{item.topic}"
        keys = chain([base_key], (f"{base_key}_{n}" for n in count(2)))
        natural_key = _pick_free(keys, taken_keys)
        order += 1
        data = template.model_dump(mode="json", by_alias=True)
        for name in _CLEARED_FIELDS:
            data[name] = None
        data.update(
            rule_id=rule_id,
            apply_track_id=track.apply_track_id,
            evidence_clause_ids=[clause_id],
            stage="APPLY",
            subject_label=item.subject,
            condition={"cmp": "==", "left": {"user": item.column}, "right": {"const": True}},
            base_date={"notice": "notice_date"},
            effect={"kind": "CANNOT_APPLY"},
            grade="REQUIRED",
            method="ENGINE",
            certainty="CONFIRMED",
            fact_source="USER_INPUT",
            validation_status="PASSED",
            source_order=order,
            source_label=item.label,
            topic_code=item.topic,
            natural_key=natural_key,
        )
        added.append(Rule.model_validate(data))
        marks.append(f"874 {rule_id}: 원문 결격 문장({item.label})의 규칙이 없어 더함")
    return added


_CLEARED_FIELDS = (
    "scope_unit",
    "household_scope_id",
    "self_check_question",
    "self_check_answer_type",
    "self_check_options",
    "conflict_group",
    "failure_reasons",
    "points_item",
    "points_item_label",
    "points_exclusive_group",
)


def _pick_free(names: Iterable[str], taken: set[str]) -> str:
    """후보 중 처음으로 겹치지 않는 이름. 고른 이름은 taken에 넣는다."""
    name = next(n for n in names if n not in taken)
    taken.add(name)
    return name


def _reads_column(rule: Rule, column: str) -> bool:
    return rule.condition is not None and f'"{column}"' in json.dumps(_dump_condition(rule))


# ---- 공통 -------------------------------------------------------------------------


def _dump_condition(rule: Rule) -> Any:
    assert rule.condition is not None
    return rule.condition.model_dump(mode="json", by_alias=True, exclude_none=True)


def _with_condition(rule: Rule, condition: Any) -> Rule:
    data = rule.model_dump(mode="json", by_alias=True)
    data["condition"] = copy.deepcopy(condition)
    return Rule.model_validate(data)

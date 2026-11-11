"""출생자녀 가산 기준표에 기준일 전 미성년 자녀 축을 더한다(P6b, 641). 코드이고 LLM을 부르지 않는다.

원문 「기준일 이후 출산 자녀가 있는 경우에는 기준일 이전 출생한 기존 미성년자녀도 포함하여 최대
2자녀로 인정」(GH·LH 표준 문구)이나 「'23.3.28. 전에 출생한 자녀가 있는 경우 +20%」 열이 있으면,
기준일 이후 출생 1명 + 기준일 전 미성년 1명 이상인 가구는 2자녀 칸을 쓴다. 추출이 기준표를
기준일 이후 출생 수 한 축으로만 만들면 이 가구가 1자녀 칸(10%)으로 비교된다(619 GLJ-16, 잘못된
"지원 불가"). 지시(488-v1)로도 LH 주석 꼴은 축이 생기지 않았다(488 정선).

그래서 조항에 위 문구가 있고, 규칙이 「기준일 이후 출생 자녀 세대범위의 count」를 축 키로 기준표를
찾으면:
- 그 세대범위를 복사해 기준일 전 미성년 자녀 세대범위(`…-PRIOR`)를 만든다. 구성원 조건은
  `birth_date < 기준일`, 공고일 기준 나이 < 19, 그리고 원래 조건의 나머지(같은 세대 등)다.
- 기준표에 축 `prior_minor_children`(0~5)를 더한다. 칸은 원래 표에서 옮긴다. 기준일 이후 0명이면
  그대로, 1명이면 min(1 + 기준일 전, 2)명 칸, 2명 이상이면 그대로다. 원래 표에 없는 칸은 만들지
  않는다(엔진은 확인 필요로 본다).
- 그 표를 찾는 규칙의 조회 키에 새 축을 더한다. 기준일 이후 축 키가 세대범위 count가 아니면(세대원
  갈래의 상수 등) 새 축 키는 0이다.
이미 기준일 전 자녀 축이 있는 표(SH, 488)와 문구가 없는 공고는 건드리지 않는다.
"""

from __future__ import annotations

import copy
import re
from collections.abc import Mapping, Sequence
from dataclasses import dataclass, field
from typing import Any

from oinkoink_ai.schema.models import HouseholdScope, LookupAxis, LookupTable, Rule

PRIOR_AXIS = "prior_minor_children"
PRIOR_AXIS_VALUES = [0, 1, 2, 3, 4, 5]
PRIOR_SUFFIX = "-PRIOR"
_MAX_COUNTED = 2  # 「최대 2자녀로 인정」
_TRIGGERS = (
    # LH 다자녀·매입임대 꼴 「최대 2인 자녀로 인정」(653)
    re.compile(r"기존\s*미성년\s*자녀도?\s*포함하여\s*최대\s*2\s*인?\s*자녀"),
    re.compile(r"28\s*일\s*전에\s*출생한\s*자녀가\s*있는"),
    re.compile(r"27\s*일\s*(?:이전|전에)\s*출생한\s*자녀"),
)
_DATE = re.compile(r"^\d{4}-\d{2}-\d{2}$")


@dataclass
class PriorMinorResult:
    rules: list[Rule]
    household_scopes: list[HouseholdScope]
    lookup_tables: list[LookupTable]
    marks: list[str] = field(default_factory=list)


def add_prior_minor_axis(
    rules: Sequence[Rule],
    scopes: Sequence[HouseholdScope],
    tables: Sequence[LookupTable],
    clause_texts: Mapping[str, str],
) -> PriorMinorResult:
    """문구가 있으면 기준표·세대범위·규칙을 고친다. 고칠 것이 없으면 받은 그대로 돌려준다."""
    result = PriorMinorResult(list(rules), list(scopes), list(tables))
    triggers = sorted(cid for cid, text in clause_texts.items() if _has_trigger(text))
    if not triggers:
        return result
    scope_data = {s.household_scope_id: _dump(s) for s in scopes}
    birth_dates = {
        sid: d for sid, data in scope_data.items() if (d := _find_birth_date(data, ">="))
    }
    prior_ids = {sid for sid, data in scope_data.items() if _find_birth_date(data, "<")}
    rule_data = [_dump(r) for r in rules]

    post_axes = _find_post_axes(rule_data, birth_dates, prior_ids)
    if not post_axes:
        return result
    new_scopes: dict[str, HouseholdScope] = {}
    for table_id, (_, post_scopes) in sorted(post_axes.items()):
        for post_id in sorted(post_scopes):
            prior_id = post_id + PRIOR_SUFFIX
            if prior_id not in new_scopes and prior_id not in scope_data:
                new_scopes[prior_id] = _build_prior_scope(
                    scope_data[post_id], prior_id, birth_dates[post_id], triggers
                )
        result.marks.append(
            f"P6b 출생자녀(641): {table_id}에 기준일 전 미성년 자녀 축을 더함"
            f"({', '.join(sorted(p + PRIOR_SUFFIX for p in post_scopes))})"
        )
    result.household_scopes += list(new_scopes.values())
    result.lookup_tables = [
        _expand_table(t, post_axes[t.lookup_table_id][0], triggers)
        if t.lookup_table_id in post_axes
        else t
        for t in tables
    ]
    result.rules = [
        _add_rule_keys(rule, data, post_axes, birth_dates)
        for rule, data in zip(rules, rule_data, strict=True)
    ]
    return result


def _has_trigger(text: str) -> bool:
    return any(p.search(text) for p in _TRIGGERS)


def _dump(obj: Rule | HouseholdScope | LookupTable) -> dict[str, Any]:
    return obj.model_dump(mode="json", by_alias=True)


def _find_birth_date(scope: dict[str, Any], op: str) -> str | None:
    """CHILD 하나만 든 세대범위에서 `birth_date {op} 날짜` 조건의 날짜."""
    members = scope.get("members") or []
    if len(members) != 1 or members[0].get("relation") != "CHILD":
        return None
    for leaf in _list_leaves(members[0].get("condition")):
        if (
            leaf.get("cmp") == op
            and leaf.get("left") == {"member": "birth_date"}
            and isinstance(const := (leaf.get("right") or {}).get("const"), str)
            and _DATE.match(const)
        ):
            return const
    return None


def _list_leaves(node: Any) -> list[dict[str, Any]]:
    if not isinstance(node, dict):
        return []
    if "all" in node:
        return [leaf for child in node["all"] for leaf in _list_leaves(child)]
    return [node]


def _list_lookups(node: Any) -> list[dict[str, Any]]:
    found = []
    if isinstance(node, dict):
        if "lookup" in node and isinstance(node.get("key"), dict):
            found.append(node)
        for value in node.values():
            found += _list_lookups(value)
    elif isinstance(node, list):
        for value in node:
            found += _list_lookups(value)
    return found


def _count_scope(operand: Any) -> str | None:
    if isinstance(operand, dict) and operand.get("agg") == "count":
        scope = operand.get("scope")
        return scope if isinstance(scope, str) else None
    return None


def _find_post_axes(
    rule_data: list[dict[str, Any]], birth_dates: dict[str, str], prior_ids: set[str]
) -> dict[str, tuple[str, set[str]]]:
    """기준표 id → (기준일 이후 출생 수 축 이름, 그 축 키가 세는 세대범위들)."""
    found: dict[str, tuple[str, set[str]]] = {}
    skip: set[str] = set()
    for data in rule_data:
        for lookup in _list_lookups(data.get("condition")):
            table_id = lookup["lookup"]
            counted = {axis: _count_scope(op) for axis, op in lookup["key"].items()}
            if PRIOR_AXIS in counted or any(s in prior_ids for s in counted.values()):
                skip.add(table_id)  # 이미 기준일 전 자녀 축이 있다(488)
                continue
            post = [(axis, s) for axis, s in counted.items() if s in birth_dates]
            if len(post) != 1:
                continue
            axis, scope_id = post[0]
            known_axis, scopes = found.get(table_id, (axis, set()))
            if known_axis != axis:
                skip.add(table_id)  # 규칙마다 축이 다르면 손대지 않는다
                continue
            found[table_id] = (axis, scopes | {scope_id})
    return {tid: value for tid, value in found.items() if tid not in skip}


def _build_prior_scope(
    post: dict[str, Any], prior_id: str, base_date: str, triggers: list[str]
) -> HouseholdScope:
    member = post["members"][0]
    rest = [
        leaf
        for leaf in _list_leaves(member.get("condition"))
        if not (leaf.get("left") == {"member": "birth_date"} and leaf.get("cmp") == ">=")
    ]
    condition = {
        "all": [
            {"cmp": "<", "left": {"member": "birth_date"}, "right": {"const": base_date}},
            {
                "cmp": "<",
                "left": {
                    "date_diff": {
                        "from": {"member": "birth_date"},
                        "to": {"notice": "notice_date"},
                        "unit": "years",
                    }
                },
                "right": {"const": 19, "unit": "years"},
            },
            *rest,
        ]
    }
    data = copy.deepcopy(post) | {
        "household_scope_id": prior_id,
        "members": [{"relation": "CHILD", "condition": condition}],
        "exceptions": None,
        "source_label": f"기준일({base_date}) 전 출생 미성년 자녀(최대 2자녀 인정)",
        "evidence_clause_ids": _merge_ids(post["evidence_clause_ids"], triggers),
        "natural_key": post["natural_key"] + "|PRIOR_MINOR",
    }
    return HouseholdScope.model_validate(data)


def _expand_table(table: LookupTable, axis: str, triggers: list[str]) -> LookupTable:
    names = [a.name for a in table.axes]
    index = names.index(axis)
    cells: dict[str, int | float | str] = {}
    for key in table.cells:
        parts = key.split("|")
        post = _as_int(parts[index])
        if post is None:
            continue
        for prior in PRIOR_AXIS_VALUES:
            counted = post if post != 1 else min(post + prior, _MAX_COUNTED)
            source = "|".join(str(counted) if i == index else p for i, p in enumerate(parts))
            if source in table.cells:
                cells[f"{key}|{prior}"] = table.cells[source]
    return table.model_copy(
        update={
            "axes": [*table.axes, LookupAxis(name=PRIOR_AXIS, values=list(PRIOR_AXIS_VALUES))],
            "cells": cells,
            "evidence_clause_ids": _merge_ids(table.evidence_clause_ids, triggers),
        }
    )


def _as_int(text: str) -> int | None:
    try:
        number = float(text)
    except ValueError:
        return None
    return int(number) if number.is_integer() else None


def _add_rule_keys(
    rule: Rule,
    data: dict[str, Any],
    post_axes: dict[str, tuple[str, set[str]]],
    birth_dates: dict[str, str],
) -> Rule:
    changed = False
    for lookup in _list_lookups(data.get("condition")):
        if lookup["lookup"] not in post_axes or PRIOR_AXIS in lookup["key"]:
            continue
        axis = post_axes[lookup["lookup"]][0]
        scope_id = _count_scope(lookup["key"].get(axis))
        if scope_id in birth_dates:
            prior = {"agg": "count", "member": "birth_date", "scope": scope_id + PRIOR_SUFFIX}
        else:
            prior = {"const": 0}
        lookup["key"][PRIOR_AXIS] = prior
        changed = True
    return Rule.model_validate(data) if changed else rule


def _merge_ids(ids: Sequence[str], extra: Sequence[str]) -> list[str]:
    return [*ids, *(cid for cid in extra if cid not in ids)]

"""취업준비생·국가유공자 갈래에 여부 칸 조건을 더한다(P6 ⑪, 494·657). 코드이고 LLM을 부르지 않는다.

`graduation_date`(최종 졸업·중퇴일)·`last_school_type`(최종 학교 유형)은 취업준비생에게만
묻는 칸이다(카탈로그 `shown_when: is_job_seeker`). 취업준비생이 아니면 해당 없음이고, 엔진은
`all` 안의 해당 없음을 빼고 본다(-414 D5). 그래서 「졸업 2년 이내 and 최종 학교 유형」 갈래에
`is_job_seeker`가 빠지면 학생도 취업준비생도 아닌 사람이 그 갈래를 충족한다(404 정선 B10-02,
LHH-14).

국가유공자 등 구분·상이 등급·보훈부 통보 순위도 국가유공자 등에게만 묻는 칸이다(`shown_when:
is_national_merit`). 갈래에 `is_national_merit`가 빠지면 유공자가 아닌 사람에게 그 칸을 물어
「입력 필요」가 되고, BE는 노출 조건이 거짓인 질문을 빼서 답할 것 없이 남는다(657 GH 경기행복주택
고령자 주거약자 B16-01, GHH-15).

그 칸을 쓰는 `all`에 여부 조건이 없으면 끝에 더하고, `all` 밖의 비교 하나면 `all`로 감싼다.
`not` 아래와 세대원 한정자(`quantify`) 안은 건드리지 않는다. 다른 `shown_when` 칸(배우자
소득 등)에는 넓히지 않는다. 그 칸들은 해당 없음을 빼는 것이 맞다(미혼자의 배우자 칸).
"""

from __future__ import annotations

from typing import Any

from oinkoink_ai.schema.models import Rule

JOB_SEEKER_FIELDS = frozenset({"graduation_date", "last_school_type"})
JOB_SEEKER_GATE: dict[str, Any] = {
    "cmp": "==",
    "left": {"user": "is_job_seeker"},
    "right": {"const": True},
}
NATIONAL_MERIT_FIELDS = frozenset(
    {"national_merit_category", "national_merit_injury_grade", "national_merit_mpva_rank"}
)
NATIONAL_MERIT_GATE: dict[str, Any] = {
    "cmp": "==",
    "left": {"user": "is_national_merit"},
    "right": {"const": True},
}
_GROUPS = ("all", "any", "not", "quantify")


def add_job_seeker_gate(rule: Rule) -> Rule | None:
    """고친 규칙, 고칠 곳이 없으면 None."""
    return _add_gate(rule, JOB_SEEKER_FIELDS, JOB_SEEKER_GATE)


def add_national_merit_gate(rule: Rule) -> Rule | None:
    """국가유공자 칸 갈래에 `is_national_merit == true`. 고친 규칙, 고칠 곳이 없으면 None."""
    return _add_gate(rule, NATIONAL_MERIT_FIELDS, NATIONAL_MERIT_GATE)


def _add_gate(rule: Rule, fields: frozenset[str], gate: dict[str, Any]) -> Rule | None:
    if rule.condition is None:
        return None
    data = rule.model_dump(mode="json", by_alias=True)
    fixed = _wrap_if_bare(_fix(data["condition"], fields, gate), fields, gate)
    if fixed == data["condition"]:
        return None
    return Rule.model_validate(data | {"condition": fixed})


def _fix(node: Any, fields: frozenset[str], gate: dict[str, Any]) -> Any:
    if not isinstance(node, dict):
        return node
    if "all" in node:
        children = [_fix(child, fields, gate) for child in node["all"]]
        uses_gated = any(_is_leaf(c) and _list_user_fields(c) & fields for c in children)
        flag = gate["left"]["user"]
        if uses_gated and not any(flag in _list_user_fields(c) for c in children):
            children.append(dict(gate))
        return {**node, "all": children}
    if "any" in node:
        return {
            **node,
            "any": [
                _wrap_if_bare(_fix(child, fields, gate), fields, gate) for child in node["any"]
            ],
        }
    return node  # not·quantify·비교는 그대로


def _wrap_if_bare(node: Any, fields: frozenset[str], gate: dict[str, Any]) -> Any:
    """`all` 밖에 혼자 있는 비교가 그 칸이면 `all`로 감싼다."""
    if _is_leaf(node) and _list_user_fields(node) & fields:
        return {"all": [node, dict(gate)]}
    return node


def _is_leaf(node: Any) -> bool:
    return isinstance(node, dict) and not any(key in node for key in _GROUPS)


def _list_user_fields(node: Any) -> set[str]:
    """식(하위 포함)이 읽는 본인 칸 이름. 세대원 한정자 안의 칸은 본인 칸이 아니라 뺀다."""
    if isinstance(node, list):
        return set().union(*(_list_user_fields(item) for item in node)) if node else set()
    if not isinstance(node, dict) or "quantify" in node:
        return set()
    found = {node["user"]} if isinstance(node.get("user"), str) else set()
    for value in node.values():
        if isinstance(value, dict | list):
            found |= _list_user_fields(value)
    return found

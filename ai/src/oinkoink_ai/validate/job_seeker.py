"""취업준비생 갈래에 `is_job_seeker == true`를 더한다(P6 ⑪, 494). 코드이고 LLM을 부르지 않는다.

`graduation_date`(최종 졸업·중퇴일)·`last_school_type`(최종 학교 유형)은 취업준비생에게만
묻는 칸이다(카탈로그 `shown_when: is_job_seeker`). 취업준비생이 아니면 해당 없음이고, 엔진은
`all` 안의 해당 없음을 빼고 본다(-414 D5). 그래서 「졸업 2년 이내 and 최종 학교 유형」 갈래에
`is_job_seeker`가 빠지면 학생도 취업준비생도 아닌 사람이 그 갈래를 충족한다(404 정선 B10-02,
LHH-14).

두 칸을 쓰는 `all`에 `is_job_seeker` 조건이 없으면 끝에 더하고, `all` 밖의 비교 하나면 `all`로
감싼다. `not` 아래와 세대원 한정자(`quantify`) 안은 건드리지 않는다. 다른 `shown_when` 칸(배우자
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
_GROUPS = ("all", "any", "not", "quantify")


def add_job_seeker_gate(rule: Rule) -> Rule | None:
    """고친 규칙, 고칠 곳이 없으면 None."""
    if rule.condition is None:
        return None
    data = rule.model_dump(mode="json", by_alias=True)
    fixed = _wrap_if_bare(_fix(data["condition"]))
    if fixed == data["condition"]:
        return None
    return Rule.model_validate(data | {"condition": fixed})


def _fix(node: Any) -> Any:
    if not isinstance(node, dict):
        return node
    if "all" in node:
        children = [_fix(child) for child in node["all"]]
        uses_gated = any(_is_leaf(c) and _list_user_fields(c) & JOB_SEEKER_FIELDS for c in children)
        if uses_gated and not any(_mentions_job_seeker(c) for c in children):
            children.append(dict(JOB_SEEKER_GATE))
        return {**node, "all": children}
    if "any" in node:
        return {**node, "any": [_wrap_if_bare(_fix(child)) for child in node["any"]]}
    return node  # not·quantify·비교는 그대로


def _wrap_if_bare(node: Any) -> Any:
    """`all` 밖에 혼자 있는 비교가 취업준비생 칸이면 `all`로 감싼다."""
    if _is_leaf(node) and _list_user_fields(node) & JOB_SEEKER_FIELDS:
        return {"all": [node, dict(JOB_SEEKER_GATE)]}
    return node


def _is_leaf(node: Any) -> bool:
    return isinstance(node, dict) and not any(key in node for key in _GROUPS)


def _mentions_job_seeker(node: Any) -> bool:
    return "is_job_seeker" in _list_user_fields(node)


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

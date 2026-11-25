"""노출 조건이 거짓인 본인 칸을 해당 없음으로 읽는다(S15P31A303-862).

카탈로그 `shown_when`이 거짓인 칸은 BE가 추가 질문으로 묻지 않는다(`QuestionResolver.isOpen`).
그런데 온보딩 저장은 온보딩 칸끼리만 뒤 칸 상태를 계산해서, 필요 시 칸(예: 배우자 장애 유형,
노출 조건 「등록 장애인 관계에 배우자 포함」)은 「해당 없음」이 아니라 「미입력」으로 남는다.
엔진이 그 칸을 물으면 사용자는 답할 질문이 없는 「입력 필요」에 머문다(충주 영구임대 LPR-31~34).

그래서 판정 전에 본인 칸의 노출 조건을 사람 사실값으로 계산해, 거짓이고 답이 없는 칸을 해당 없음에
더한다. 해당 없음이 된 칸이 또 다른 칸의 조건이면 이어서 계산한다.

- 계산하는 조건: `EQ`·`GT`·`CONTAINS_ANY`와 그 `all`·`any`. 조건 칸이 해당 없음이면 거짓이다.
- 계산하지 않는 조건(그 칸은 지금처럼 둔다): 공고 지역 비교 `EQ_NOTICE_REGION`, 날짜 비교
  `NOT_AFTER_TODAY`, 조건 칸 값이 없거나 모름인 경우.
- 자녀·세대원 행 칸(`children[].…`, `household_members[].…`)은 보지 않는다.
"""

from __future__ import annotations

from functools import cache
from typing import Any

from oinkoink_ai.catalog import get_column_catalog
from oinkoink_ai.catalog.models import AllOf, AnyOf, Comparison, Condition, ConditionOp
from oinkoink_ai.judgment.contract import DetailRequest

_MAX_ROUNDS = 5  # 카탈로그의 선행 깊이는 2단계다


@cache
def _list_person_gates() -> tuple[tuple[str, Condition], ...]:
    """본인 칸 중 노출 조건이 있는 칸과 그 조건."""
    return tuple(
        (column.key, column.shown_when)
        for column in get_column_catalog().columns
        if column.shown_when is not None and "[" not in column.key
    )


def apply_gated_fields(request: DetailRequest) -> DetailRequest:
    """노출 조건이 거짓이고 답이 없는 본인 칸을 `not_applicable_fields`에 더한 요청."""
    person = request.person
    facts = person.facts
    unknown = set(person.unknown_fields)
    not_applicable = list(person.not_applicable_fields)
    added = False
    for _ in range(_MAX_ROUNDS):
        closed = set(not_applicable)
        more = [
            key
            for key, condition in _list_person_gates()
            if facts.get(key) is None
            and key not in unknown
            and key not in closed
            and _evaluate(condition, facts, unknown, closed) is False
        ]
        if not more:
            break
        not_applicable += more
        added = True
    if not added:
        return request
    return request.model_copy(
        update={"person": person.model_copy(update={"not_applicable_fields": not_applicable})}
    )


def _evaluate(
    condition: Condition, facts: dict[str, Any], unknown: set[str], closed: set[str]
) -> bool | None:
    """참·거짓, 모르면 None."""
    if isinstance(condition, AllOf):
        results = [_evaluate(c, facts, unknown, closed) for c in condition.all_of]
        if False in results:
            return False
        return True if all(r is True for r in results) else None
    if isinstance(condition, AnyOf):
        results = [_evaluate(c, facts, unknown, closed) for c in condition.any_of]
        if True in results:
            return True
        return False if all(r is False for r in results) else None
    return _compare(condition, facts, unknown, closed)


def _compare(
    comparison: Comparison, facts: dict[str, Any], unknown: set[str], closed: set[str]
) -> bool | None:
    column = comparison.column
    if "[" in column or column in unknown:
        return None
    if column in closed:
        return False
    value = facts.get(column)
    if value is None:
        return None
    match comparison.op:
        case ConditionOp.EQ:
            return value == comparison.value
        case ConditionOp.GT:
            if isinstance(value, bool) or not isinstance(value, int | float):
                return None
            return value > comparison.value
        case ConditionOp.CONTAINS_ANY:
            if not isinstance(value, list | tuple):
                return None
            wanted = comparison.value
            wanted = set(wanted) if isinstance(wanted, list | tuple) else {wanted}
            return bool(wanted & set(value))
    return None

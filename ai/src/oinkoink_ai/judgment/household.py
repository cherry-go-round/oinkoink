"""세대범위(household_scope) → 세대원 목록(설계 4절 household.py).

관계(SELF·PARENT …)로 사람을 고르고 구성원 조건을 조건식 해석기로 계산한다. 구성원 조건이
빠짐·모름이면 그 사람은 "포함 여부 모름"으로 따로 둔다(D4). `exceptions`는 원문 메모라 읽지
않고(예외는 규칙 조건식에 이미 들어 있다), `applies_when`은 1차에 다루지 않아 판정 불가다.
"""

from __future__ import annotations

from dataclasses import dataclass

from oinkoink_ai.judgment.context import JudgmentContext, Subject
from oinkoink_ai.judgment.values import Missing, Unjudgeable, Unknown

type Uncertainty = Missing | Unknown | Unjudgeable

# 세대원 행의 카탈로그 관계 코드 → 세대범위 관계(-414 D3). 추출 지시는 공고 정의의 관계로 적을
# 수 없는 그 밖의 세대원을 HOUSEHOLD_MEMBER로 적는다. 같은 등본 여부는 여기서 거르지 않고
# 세대범위의 구성원 조건(`is_resident_together`)이 가른다
_SCOPE_RELATIONS = {
    "GRANDPARENT": "HOUSEHOLD_MEMBER",
    "SPOUSE_PARENT_OR_GRANDPARENT": "HOUSEHOLD_MEMBER",
    "GRANDCHILD": "HOUSEHOLD_MEMBER",
}


@dataclass(frozen=True)
class ScopeMembers:
    included: tuple[Subject, ...]
    # 포함 여부를 모르는 사람과 그 까닭(구성원 조건의 빠진 칸 등)
    uncertain: tuple[tuple[Subject, Uncertainty], ...] = ()


def list_scope_members(ctx: JudgmentContext, scope_id: str) -> ScopeMembers | Unjudgeable:
    """세대범위에 드는 사람. 세대범위를 못 찾거나 다루지 못하는 꼴이면 판정 불가."""
    # 구성원 조건 계산에 해석기가 필요하고, 해석기는 세대범위를 쓰므로 여기서 읽는다
    from oinkoink_ai.judgment.evaluate import evaluate_expr

    scope = ctx.find_scope(scope_id)
    if scope is None:
        return Unjudgeable("REF_UNRESOLVED")
    if scope.applies_when is not None:
        return Unjudgeable("UNSUPPORTED")

    included: list[Subject] = []
    uncertain: list[tuple[Subject, Uncertainty]] = []
    for spec in scope.members:
        if spec.relation == "SELF":
            candidates = [ctx.self_subject]
        else:
            candidates = [
                s
                for s in ctx.list_member_subjects()
                if _SCOPE_RELATIONS.get(s.relation, s.relation) == spec.relation
            ]
        for subject in candidates:
            if spec.condition is None:
                included.append(subject)
                continue
            outcome = evaluate_expr(spec.condition, ctx.with_member(subject))
            if outcome.result == "MET":
                included.append(subject)
            elif outcome.result == "NEEDS_INPUT":
                uncertain.append((subject, Missing(outcome.missing_fields)))
            elif outcome.result == "NEEDS_REVIEW":
                if "USER_UNKNOWN" in outcome.reasons:
                    uncertain.append((subject, Unknown(())))
                else:
                    uncertain.append((subject, Unjudgeable(outcome.reasons[0])))
    return ScopeMembers(tuple(included), tuple(uncertain))

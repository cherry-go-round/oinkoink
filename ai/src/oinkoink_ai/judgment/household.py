"""세대범위(household_scope) → 세대원 목록(설계 4절 household.py).

관계(SELF·PARENT …)로 사람을 고르고 구성원 조건을 조건식 해석기로 계산한다. 구성원 조건이
빠짐·모름이면 그 사람은 "포함 여부 모름"으로 따로 둔다(D4). `exceptions`는 원문 메모라 읽지
않고(예외는 규칙 조건식에 이미 들어 있다), `applies_when`이 맞을 때만 범위를 쓴다(-404).

온보딩 답보다 행이 모자라면 없는 사람을 포함 여부 모름으로 둔다(-460). 「행이 아직 없음」과
「사람이 없음」을 가르기 위해서다. 한정자는 조건이 그 사람과 상관없이 통과하면 막지 않는다.

포함 여부 모름의 까닭은 둘로 가른다(-662). 사용자가 「모름」을 고른 칸이면 그 칸 이름을 단 모름
(`USER_UNKNOWN`), 앱에 정보가 없는 사람을 엔진이 자리로 둔 것이면 판정 불가 `MEMBER_UNLISTED`다.
칸 이름 없는 모름은 합계·인원 계산(`merge_values`)에서 빠지므로 쓰지 않는다.
"""

from __future__ import annotations

from dataclasses import dataclass, replace
from typing import Any

from oinkoink_ai.judgment.context import UNJUDGEABLE_FIELD_PREFIXES, JudgmentContext, Subject
from oinkoink_ai.judgment.values import (
    Known,
    Missing,
    NotApplicable,
    Outcome,
    Unjudgeable,
    Unknown,
)
from oinkoink_ai.schema.models import HouseholdScope

type Uncertainty = Missing | Unknown | Unjudgeable

# 세대원 행의 카탈로그 관계 코드 → 세대범위 관계(-414 D3). 추출 지시는 공고 정의의 관계로 적을
# 수 없는 그 밖의 세대원을 HOUSEHOLD_MEMBER로 적는다. 같은 등본 여부는 여기서 거르지 않고
# 세대범위의 구성원 조건(`is_resident_together`)이 가른다
_SCOPE_RELATIONS = {
    "GRANDPARENT": "HOUSEHOLD_MEMBER",
    "SPOUSE_PARENT_OR_GRANDPARENT": "HOUSEHOLD_MEMBER",
    "GRANDCHILD": "HOUSEHOLD_MEMBER",
}


# 세대범위 관계 → 온보딩 인원 칸(`co_registered_counts`)의 관계 코드
_COUNT_CODES = {
    "PARENT": ("PARENT",),
    "HOUSEHOLD_MEMBER": ("GRANDPARENT", "SPOUSE_PARENT_OR_GRANDPARENT", "GRANDCHILD"),
}
_OTHER_RELATIONS = frozenset({"HOUSEHOLD_MEMBER", "OTHER", "STEP_PARENT"})
# 온보딩 1-4가 답하는 관계. 배우자·자녀는 혼인 여부와 자녀 목록이 정한다
_REGISTERED_RELATIONS = frozenset(_COUNT_CODES) | _OTHER_RELATIONS
_PARENT_SCOPE_RELATIONS = frozenset({"SELF", "PARENT", "STEP_PARENT"})
_UNLISTED_ID_PREFIX = "UNLISTED-"
# 앱에 정보가 없는 사람(-662). 사용자 「모름」과 달리 다시 물을 칸이 없다
_MEMBER_UNLISTED = Unjudgeable("MEMBER_UNLISTED")
_HAS_REGISTERED = "has_co_registered_members"
_RELATIONS = "co_registered_relations"
_COUNTS = "co_registered_counts"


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
        gate = evaluate_expr(scope.applies_when, ctx)
        if gate.result != "MET":
            return _explain_gate(gate)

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
        # 카탈로그에 계부모가 없어 OTHER 행이 계부모일 수 있다(-460, 사례 F)
        if spec.relation == "STEP_PARENT":
            uncertain += [
                (s, _MEMBER_UNLISTED) for s in ctx.list_member_subjects() if s.relation == "OTHER"
            ]
        # 판정 불가 칸을 읽는 구성원 조건은 행이 없어도 판정 불가다(-460, 사례 D)
        if not candidates and spec.condition and reads_unsupported_field(spec.condition):
            subject = Subject(f"{_UNLISTED_ID_PREFIX}{spec.relation}", spec.relation, {})
            uncertain.append((subject, Unjudgeable("UNSUPPORTED")))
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
                    uncertain.append((subject, Unknown(outcome.unknown_fields)))
                else:
                    uncertain.append((subject, Unjudgeable(outcome.reasons[0])))
        uncertain += _list_unlisted_people(ctx, spec.relation, scope)
    uncertain += _list_spouse_household(ctx, scope)
    return ScopeMembers(_mark_partial_together(ctx, included), tuple(uncertain))


def _explain_gate(gate: Outcome) -> ScopeMembers | Unjudgeable:
    """`applies_when`이 맞지 않을 때(-404). 조건 칸이 빠졌거나 모르면 그 칸으로 묻는다. 거짓이면
    이 범위를 쓰는 경우가 아니라 판정 불가다. 다른 경우의 범위는 규칙 조건식의 다른 갈래가 쓴다."""
    # 누가 드는지 모르니 값 없는 사람 하나를 포함 여부 모름으로 둔다.
    # 본인 행을 쓰면 본인 값으로 조건이 통과해 버린다
    unknown_people = Subject(f"{_UNLISTED_ID_PREFIX}SCOPE", "HOUSEHOLD_MEMBER", {})
    if gate.result == "NEEDS_INPUT":
        return ScopeMembers((), ((unknown_people, Missing(gate.missing_fields)),))
    if gate.result == "NEEDS_REVIEW" and "USER_UNKNOWN" in gate.reasons:
        return ScopeMembers((), ((unknown_people, Unknown(gate.unknown_fields)),))
    return Unjudgeable("UNSUPPORTED")


def _list_spouse_household(
    ctx: JudgmentContext, scope: HouseholdScope
) -> list[tuple[Subject, Uncertainty]]:
    """세대 분리된 배우자의 등본에 있는 사람(-408). LH 세대구성원 정의는 이들을 넣지만 행이 없다.

    배우자가 따로 등재돼 있으면 그 등본의 사람을 앱이 모르니 포함 여부 모름이다. 배우자는 조건 없이,
    직계존비속은 같은 등본 조건으로 적은 세대구성원 범위에서만 본다. 「본인과 부모」 범위는 아니다.

    예비신혼부부는 빼고 본다(-662). 「현재 주민등록표 등본 구성에도 불구하고 예비신혼부부
    세대구성원을 대상으로」(SH 강북 `NV-SH-311965-1`) 보고, 그 세대는 혼인으로 구성될 세대라
    예비배우자 등본의 다른 사람은 들지 않는다. 예비배우자 본인은 배우자 행으로 그대로 본다.
    """
    from oinkoink_ai.judgment.derived import read_user_field  # derived가 이 모듈을 쓴다

    engaged = read_user_field("is_engaged", ctx)
    if isinstance(engaged, Known) and engaged.value is True:
        return []
    spouse = [s for s in scope.members if s.relation == "SPOUSE"]
    if not spouse or spouse[0].condition is not None:
        return []
    conditions = [s.condition.model_dump_json(by_alias=True) for s in scope.members if s.condition]
    if not any("is_resident_together" in condition for condition in conditions):
        return []
    separate = read_user_field("spouse_registered_separately", ctx)
    if isinstance(separate, Known) and separate.value is not True:
        return []
    if isinstance(separate, NotApplicable):
        return []
    why: Uncertainty = _MEMBER_UNLISTED if isinstance(separate, Known) else separate
    return [(Subject(f"{_UNLISTED_ID_PREFIX}SPOUSE_HOUSEHOLD", "HOUSEHOLD_MEMBER", {}), why)]


def _mark_partial_together(ctx: JudgmentContext, included: list[Subject]) -> tuple[Subject, ...]:
    """같은 등본 묶음 행 중 일부만 범위에 들면 그 행에 표시한다(-456 D1). 묶음 값은 여러 사람의
    합이라 일부 사람 몫으로 나눌 수 없다. 범위에 못 든 행(포함 여부 모름 포함)이 있으면 일부다."""
    covered: dict[str, set[str | None]] = {}
    for subject in ctx.list_member_subjects():
        if subject.together is not None:
            covered.setdefault(subject.together.member_id or "", set()).add(subject.member_id)
    chosen: dict[str, set[str | None]] = {}
    for subject in included:
        if subject.together is not None:
            chosen.setdefault(subject.together.member_id or "", set()).add(subject.member_id)
    partial = {group for group, ids in chosen.items() if ids != covered.get(group, set())}
    return tuple(
        replace(s, together_partial=True)
        if s.together is not None and (s.together.member_id or "") in partial
        else s
        for s in included
    )


def reads_unsupported_field(expr: Any) -> bool:
    """조건식이 판정 불가 칸(`UNSUPPORTED|`·`NO_COLUMN|`)을 읽는지. 모델이든 그 덤프든 받는다."""
    node = expr.model_dump(mode="json", by_alias=True) if hasattr(expr, "model_dump") else expr
    if isinstance(node, list):
        return any(reads_unsupported_field(child) for child in node)
    if not isinstance(node, dict):
        return False
    names = (node.get("user"), node.get("member"))
    if any(isinstance(n, str) and n.startswith(UNJUDGEABLE_FIELD_PREFIXES) for n in names):
        return True
    return any(reads_unsupported_field(child) for child in node.values())


def is_unlisted(subject: Subject) -> bool:
    """행이 없어 자리만 둔 사람인지. 화면 재료에 내지 않는다."""
    return (subject.member_id or "").startswith(_UNLISTED_ID_PREFIX)


def _list_unlisted_people(
    ctx: JudgmentContext, relation: str, scope: HouseholdScope
) -> list[tuple[Subject, Uncertainty]]:
    """온보딩 답에는 있는데 행이 없는 사람. (자리표시 사람, 포함 여부 모름의 까닭)."""
    if relation not in _REGISTERED_RELATIONS:
        return []
    person = ctx.request.person
    rows = [m for m in person.members if m.facts.get("is_resident_together") is not False]
    unknown = set(person.unknown_fields)
    registered = person.facts.get(_HAS_REGISTERED)
    people: list[tuple[Subject, Uncertainty]] = []
    if _HAS_REGISTERED in unknown:
        people = [_build_unlisted(ctx, relation, Unknown((_HAS_REGISTERED,)))]
    elif registered is None and _HAS_REGISTERED not in person.not_applicable_fields:
        people = [_build_unlisted(ctx, relation, Missing((_HAS_REGISTERED,)))]
    elif registered is True:
        people = [
            _build_unlisted(ctx, relation, _MEMBER_UNLISTED)
            for _ in range(_count_unlisted(person, relation, rows))
        ]
    if not people and relation == "PARENT" and _needs_parent_row(scope, person.members):
        # 등본과 상관없는 부모 범위. 따로 사는 부모는 온보딩 인원에도 행에도 없다
        subject = Subject(f"{_UNLISTED_ID_PREFIX}{relation}", relation, {})
        people = [(subject, _MEMBER_UNLISTED)]
    return people


def _build_unlisted(
    ctx: JudgmentContext, relation: str, why: Uncertainty
) -> tuple[Subject, Uncertainty]:
    """온보딩이 말한 사람은 같은 등본이다. 주택은 5-2 답으로 정한다."""
    subject = Subject(
        f"{_UNLISTED_ID_PREFIX}{relation}",
        relation,
        {"is_resident_together": True},
        house_fallback=ctx.read_household_house(),
    )
    return subject, why


def _count_unlisted(person: Any, relation: str, rows: list[Any]) -> int:
    """1-4에 「있음」이라고 답한 사람 중 행이 없는 수. 관계·인원을 모르면 1자리다."""
    unknown = set(person.unknown_fields)
    relations = person.facts.get(_RELATIONS)
    if _RELATIONS in unknown or relations is None:
        return 1
    codes = [c for c in _COUNT_CODES.get(relation, ()) if c in relations]
    missing = 0
    if codes and _COUNTS in unknown:
        missing = 1
    elif codes:
        counts = person.facts.get(_COUNTS) or {}
        missing = sum(
            max(0, int(counts.get(c, 1)) - sum(m.relation == c for m in rows)) for c in codes
        )
    has_other_gap = (
        relation in _OTHER_RELATIONS
        and "OTHER" in relations
        and not any(m.relation == "OTHER" for m in rows)
    )
    return missing + int(has_other_gap)


def _needs_parent_row(scope: HouseholdScope, members: Any) -> bool:
    """관계가 본인·부모·계부모뿐인 범위는 「본인과 부모」 요건이다. 세대구성원 범위와 달리
    등본과 상관없이 부모를 보므로 부모 행이 없으면 모른다(-460). 구성원 조건이 같은 등본만 보면
    온보딩 답으로 충분하다."""
    if not {s.relation for s in scope.members} <= _PARENT_SCOPE_RELATIONS:
        return False
    if any(m.relation == "PARENT" for m in members):
        return False
    conditions = [s.condition.model_dump_json(by_alias=True) for s in scope.members if s.condition]
    return not any("is_resident_together" in condition for condition in conditions)

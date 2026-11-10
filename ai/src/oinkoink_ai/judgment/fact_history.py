"""프로필 시점별 값(`person.fact_history`)에서 한 날짜의 사람 스냅샷을 고른다(-624, BE ADR 0020).

규칙은 그 규칙의 기준일로, 규칙 밖(경로 식별·서류·적용 대상)은 공고일로 고른다
(`JudgmentContext.with_fact_date`). 이력에 없는 칸은 지금 값(`facts` 등)을 그대로 둔다.
"""

from __future__ import annotations

from datetime import date

from oinkoink_ai.judgment.contract import FactHistoryEntry, Person


def find_fact_entry(entries: list[FactHistoryEntry], day: date) -> FactHistoryEntry | None:
    """`day`와 같거나 앞인 `from` 중 가장 늦은 행. `day`가 첫 `from`보다 앞이면 첫 행이다.
    행 순서에 기대지 않고 `from`으로 고른다. 행이 없으면 None."""
    if not entries:
        return None
    earlier = [e for e in entries if e.from_ <= day]
    if earlier:
        return max(earlier, key=lambda e: e.from_)
    return min(entries, key=lambda e: e.from_)


def apply_fact_history(person: Person, day: date) -> Person:
    """이력 칸을 `day`의 행으로 바꾼 사람. 값뿐 아니라 상태도 그 행 것이다: `ANSWERED`는 값,
    `UNKNOWN`은 모름, `NOT_APPLICABLE`은 해당 없음, `NOT_ANSWERED`는 키 없음(미입력).
    이력이 없으면 사람을 그대로 돌려준다."""
    if not person.fact_history:
        return person
    facts = dict(person.facts)
    unknown = list(person.unknown_fields)
    not_applicable = list(person.not_applicable_fields)
    for key, entries in person.fact_history.items():
        entry = find_fact_entry(entries, day)
        if entry is None:
            continue
        facts.pop(key, None)
        unknown = [k for k in unknown if k != key]
        not_applicable = [k for k in not_applicable if k != key]
        match entry.state:
            case "ANSWERED":
                facts[key] = entry.value
            case "UNKNOWN":
                unknown.append(key)
            case "NOT_APPLICABLE":
                not_applicable.append(key)
    return person.model_copy(
        update={
            "facts": facts,
            "unknown_fields": unknown,
            "not_applicable_fields": not_applicable,
        }
    )

"""규칙 분류: 규칙이 읽는 칸의 카탈로그 분류로 판정할지 가른다(S15P31A303-392).

| 분류 | 규칙 처리 |
| --- | --- |
| 온보딩·필요할 때 받는 공통·공고 전용·계산 | 조건식 계산(`JUDGE`) |
| 결격 직접 확인 | 계산·질문 없이 종합에서 빼고 직접 확인할 사항으로(`DIRECT_CHECK`) |
| 절차·기업 신청 | 판정 대상이 아니다. 조건 목록에서 뺀다(`EXCLUDED`, D4) |
| 검토 후보·카탈로그에 없는 본인 칸 | 묻지 않고 확인 필요(`UNSUPPORTED`) |

결격·절차 칸이 다른 칸과 한 규칙에 섞이면 확인 필요다. 나누는 일은 추출(-415)이다.

- 세대원 칸(D5): 사람 행 칼럼(`birth_date` 등, 카탈로그 `storage.column`)이나 `children[]`
  칸이면 그 분류를 쓰고, 결격·절차·검토 후보 칼럼 키와 같으면 그 분류를 쓴다. 나머지 세대원 칸
  (세대원 소득 등)은 카탈로그에 사람별 칸이 아직 없어(-456) 지금처럼 계산한다.
- 재추출 전 자가 확인 규칙(D1): 칼럼이 없다. 효과가 막는 쪽(CANNOT_APPLY·VOID)이면 결격처럼
  직접 확인, 통과 조건이면 확인 필요다. -415 재추출 뒤 지운다.
- 미등록 규칙(`method` UNSUPPORTED, -415): 칼럼 밖 조건이다. 막는 쪽이면 자가 확인과 같이 직접
  확인이다. 통과 조건이면 지금처럼 계산한 뒤 확인 필요를 덧씌운다(자리표시가 있고 충족 안 됨이면
  그대로 둔다, -639 `evaluate.evaluate_rule`).
- 추출이 판정 불가로 표시한 카탈로그 밖 칸(`UNSUPPORTED|`)과 칸 없는 요건의 자리표시(`NO_COLUMN|`,
  -639)는 이미 계산에서 판정 불가라 분류에서 뺀다.
"""

from __future__ import annotations

from collections.abc import Iterable
from dataclasses import dataclass
from enum import StrEnum
from functools import lru_cache

from oinkoink_ai.catalog import CatalogColumn, Category, get_column_catalog
from oinkoink_ai.judgment.context import UNJUDGEABLE_FIELD_PREFIXES
from oinkoink_ai.schema.codes import EffectKind, JudgmentMethod
from oinkoink_ai.schema.models import Rule

_CHILD_PREFIX = "children[]."
_BLOCKING_EFFECTS = (EffectKind.CANNOT_APPLY, EffectKind.VOID)
_JUDGED = frozenset(
    {
        Category.ONBOARDING,
        Category.ON_DEMAND,
        Category.NOTICE_SPECIFIC,
        Category.DERIVED,
        Category.WORKPLACE_DERIVED,
    }
)
_EXCLUDED = frozenset({Category.PROCEDURE, Category.COMPANY})


class RuleClass(StrEnum):
    JUDGE = "JUDGE"
    DIRECT_CHECK = "DIRECT_CHECK"
    EXCLUDED = "EXCLUDED"
    UNSUPPORTED = "UNSUPPORTED"


@dataclass(frozen=True)
class RuleClassification:
    kind: RuleClass
    # 직접 확인할 결격 칼럼. 옛 자가 확인 규칙은 비어 있다
    columns: tuple[CatalogColumn, ...] = ()


JUDGE = RuleClassification(RuleClass.JUDGE)


def classify_rule(rule: Rule, field_refs: Iterable[tuple[str, str]]) -> RuleClassification:
    """`field_refs`는 조건식이 읽는 (`user`·`member`, 칸 이름)이다(`evaluate.list_field_refs`)."""
    if rule.method == JudgmentMethod.SELF_CHECK:
        if rule.effect.kind in _BLOCKING_EFFECTS:
            return RuleClassification(RuleClass.DIRECT_CHECK)
        return RuleClassification(RuleClass.UNSUPPORTED)
    # 415 뒤에는 칼럼 밖 조건이 자가 확인 대신 미등록(UNSUPPORTED)으로 나온다. 막는 쪽이면
    # 옛 자가 확인과 같이 직접 확인할 사항이다(-408 재호출, 외국인 신청 불가 등)
    if rule.method == JudgmentMethod.UNSUPPORTED and rule.effect.kind in _BLOCKING_EFFECTS:
        return RuleClassification(RuleClass.DIRECT_CHECK)

    categories: set[Category | None] = set()
    disqualifications: list[CatalogColumn] = []
    for kind, name in field_refs:
        if name.startswith(UNJUDGEABLE_FIELD_PREFIXES):
            continue
        column = _find_user_column(name) if kind == "user" else _find_member_column(name)
        if column is None:
            # 카탈로그에 없는 본인 칸이면 None, 사람별 칸이 아직 없는 세대원 칸이면 계산한다
            categories.add(None if kind == "user" else Category.ON_DEMAND)
            continue
        categories.add(column.category)
        if column.category == Category.DISQUALIFICATION:
            disqualifications.append(column)

    if categories <= _JUDGED:
        return JUDGE
    if None in categories or Category.REVIEW_CANDIDATE in categories:
        return RuleClassification(RuleClass.UNSUPPORTED)
    if categories == {Category.DISQUALIFICATION}:
        return RuleClassification(RuleClass.DIRECT_CHECK, tuple(dict.fromkeys(disqualifications)))
    if categories <= _EXCLUDED:
        return RuleClassification(RuleClass.EXCLUDED)
    # 결격·절차 칸이 계산할 칸과 섞인 규칙
    return RuleClassification(RuleClass.UNSUPPORTED)


def _find_user_column(name: str) -> CatalogColumn | None:
    return _index_columns()[0].get(name)


def _find_member_column(name: str) -> CatalogColumn | None:
    """세대원 칸(D5). 사람 행 칼럼·자녀 칸이면 그 칼럼, 결격·절차·검토 후보 키면 그 칼럼, 아니면
    None(카탈로그에 사람별 칸이 없음, -456 전)."""
    by_key, by_person_column = _index_columns()
    found = by_person_column.get(name) or by_key.get(_CHILD_PREFIX + name)
    if found is not None:
        return found
    column = by_key.get(name)
    if column is not None and column.category not in _JUDGED:
        return column
    return None


@lru_cache
def _index_columns() -> tuple[dict[str, CatalogColumn], dict[str, CatalogColumn]]:
    """(칼럼 키 → 칼럼, 사람 행 칼럼 이름 → 칼럼)."""
    catalog = get_column_catalog()
    by_key = {c.key: c for c in catalog.columns}
    by_person_column = {
        c.storage.column: c
        for c in catalog.columns
        if c.storage is not None and c.storage.person_type is not None and c.storage.column
    }
    return by_key, by_person_column

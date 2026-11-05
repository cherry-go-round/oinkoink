"""카탈로그 안의 참조·일관성 검사. 칸 모양은 모델(`models.py`)이 막고, 여기서는 칼럼 사이를 본다."""

from __future__ import annotations

import re
from collections import Counter
from collections.abc import Iterator

from oinkoink_ai.catalog.models import (
    AllOf,
    CatalogColumn,
    Category,
    ColumnCatalog,
    Comparison,
    Condition,
    ConditionOp,
    PersonType,
    StorageTable,
    ValueType,
)

SECTIONS_BY_CATEGORY: dict[Category, frozenset[str]] = {
    Category.ONBOARDING: frozenset(f"{n}/8" for n in range(1, 9)),
    Category.ON_DEMAND: frozenset({"2-1", "2-2", "2-3"}),
    Category.REVIEW_CANDIDATE: frozenset({"2-4"}),
    Category.NOTICE_SPECIFIC: frozenset({"3"}),
    Category.DISQUALIFICATION: frozenset({"4"}),
    Category.DERIVED: frozenset({"5-1"}),
    Category.WORKPLACE_DERIVED: frozenset({"5-2"}),
    Category.PROCEDURE: frozenset({"5-3"}),
    Category.COMPANY: frozenset({"5-4"}),
}

# 묻고 저장하는 분류. 이름·값 형식·대상·저장 위치가 있어야 한다
ASKED_CATEGORIES = frozenset({Category.ONBOARDING, Category.ON_DEMAND, Category.NOTICE_SPECIFIC})
# 저장 위치를 둘 수 있는 분류. 검토 후보(2-4)는 묻지 않지만
# -281이 만든 DB 칼럼이 있어 위치를 남긴다(-447)
STORED_CATEGORIES = ASKED_CATEGORIES | {Category.REVIEW_CANDIDATE}

# 본인 1:1 표. 칼럼 이름 = key(B1 4.1)
PROFILE_TABLES = frozenset(
    {
        StorageTable.MEMBER_PROFILE_BASIC,
        StorageTable.MEMBER_PROFILE_EXTRA,
        StorageTable.MEMBER_PROFILE_CHECKLIST,
    }
)

# 자녀 하위 칸 중 B1 공통 칼럼 이름이 다른 것(B1 4.4)
CHILD_COLUMN_ALIASES = {"child_birth_date": "birth_date"}

CHILD_PREFIX = "children[]."
CODE_TYPES = frozenset({ValueType.ENUM, ValueType.ENUM_LIST})
CODE_PATTERN = re.compile(r"[A-Z][A-Z0-9_]*")
# unconfirmed에 적을 수 있는 속성. 식별·분류 칸은 확정본에서 온다
UNCONFIRMABLE = frozenset(CatalogColumn.model_fields) - {"key", "category", "section"}


def list_catalog_problems(catalog: ColumnCatalog) -> list[str]:
    """문제 문장 목록. 없으면 빈 목록."""
    problems = _list_duplicate_keys(catalog)
    by_key = {c.key: c for c in catalog.columns}
    for column in catalog.columns:
        problems += [f"{column.key}: {p}" for p in _list_column_problems(column, by_key)]
    return problems


def _list_duplicate_keys(catalog: ColumnCatalog) -> list[str]:
    counts = Counter(c.key for c in catalog.columns)
    return [f"{key}: key가 {n}번 나온다" for key, n in counts.items() if n > 1]


def _list_column_problems(column: CatalogColumn, by_key: dict[str, CatalogColumn]) -> list[str]:
    problems: list[str] = []
    if column.section not in SECTIONS_BY_CATEGORY[column.category]:
        problems.append(f"절 {column.section}은 분류 {column.category}와 맞지 않는다")
    asked = column.category in ASKED_CATEGORIES
    for name in ("name", "value", "subject", "storage"):
        if asked and getattr(column, name) is None:
            problems.append(f"묻는 칼럼인데 {name}이 없다")
    if column.category not in STORED_CATEGORIES and column.storage is not None:
        problems.append("묻지 않는 칼럼인데 저장 위치가 있다")
    if (column.question is not None or column.skip is not None) and not asked:
        problems.append("묻지 않는 칼럼인데 질문·넘어가기가 있다")
    problems += _list_value_problems(column)
    problems += _list_option_problems(column)
    problems += _list_storage_problems(column)
    if column.shown_when is not None:
        problems += _list_condition_problems(column.shown_when, by_key)
    problems += _list_reference_problems(column, by_key)
    return problems


def _list_value_problems(column: CatalogColumn) -> list[str]:
    value = column.value
    problems: list[str] = []
    if value is None:
        if column.as_of_date:
            problems.append("값 형식이 없는데 입력일 칼럼이 있다")
        return problems
    confirmed = "value" not in column.unconfirmed
    if value.options is not None and value.type not in CODE_TYPES:
        problems.append(f"{value.type}에는 선택지를 두지 않는다")
    if value.type in CODE_TYPES and confirmed and not value.options:
        problems.append("확정된 코드 칼럼인데 선택지가 없다")
    if (value.map_keys is not None) != (value.type == ValueType.MAP):
        problems.append("MAP 키는 MAP 칼럼에만, MAP 칼럼에는 반드시 둔다")
    if column.as_of_date and value.type != ValueType.LONG:
        problems.append("입력일 칼럼은 금액(LONG)에만 둔다")
    return problems


def _list_option_problems(column: CatalogColumn) -> list[str]:
    """선택지 코드 모양과 문구 키. 코드는 DB 허용 값 CHECK와 공고 규칙 비교에 그대로 쓴다(-447)."""
    value = column.value
    options = value.options if value else None
    problems: list[str] = []
    if options is not None:
        bad = [code for code in options if not CODE_PATTERN.fullmatch(code)]
        if bad:
            problems.append(f"선택지 코드는 대문자 SNAKE_CASE로 쓴다: {bad}")
        if len(set(options)) != len(options):
            problems.append("선택지 코드가 겹친다")
    labels = value.option_labels if value else None
    if labels is not None and tuple(labels) != options:
        problems.append("선택지 문구의 키는 선택지 코드와 같은 순서로 둔다")
    if value is not None and value.type in CODE_TYPES:
        # 특수 답(「해당 없음」 = 빈 목록 등)도 저장 값이라 허용 코드 안에 있어야 한다
        for answer in column.special_answers:
            if answer.value is None:
                continue
            codes = answer.value if isinstance(answer.value, tuple) else (answer.value,)
            unknown = sorted({str(code) for code in codes} - set(options or ()))
            if unknown:
                problems.append(f"특수 답 「{answer.label}」의 코드 {unknown}가 선택지에 없다")
    return problems


def _list_storage_problems(column: CatalogColumn) -> list[str]:
    storage = column.storage
    if storage is None:
        return []
    key = column.key
    problems: list[str] = []
    if storage.table in PROFILE_TABLES:
        if storage.person_type is not None:
            problems.append("본인 표에는 person_type을 두지 않는다")
        if storage.map_columns is not None:
            map_keys = column.value.map_keys if column.value else None
            if storage.column is not None or tuple(storage.map_columns) != map_keys:
                problems.append("map_columns는 칼럼 없이 MAP 키와 같은 순서로 둔다")
        elif storage.column != key:
            problems.append(f"저장 칼럼 {storage.column}이 key와 다르다")
    elif storage.table == StorageTable.MEMBER_HOUSEHOLD_PERSON:
        problems += _list_person_storage_problems(column)
    elif storage.column is not None or storage.person_type is not None:
        problems.append("공고 전용 답은 answers_json 안 키라 칼럼·person_type을 두지 않는다")
    if column.category == Category.NOTICE_SPECIFIC and storage.table != (
        StorageTable.NOTICE_SPECIFIC_RESPONSE
    ):
        problems.append("공고 전용 칼럼은 notice_specific_response에 저장한다")
    return problems


def _list_person_storage_problems(column: CatalogColumn) -> list[str]:
    storage = column.storage
    assert storage is not None
    key = column.key
    if storage.person_type is None:
        return ["자녀·세대원 표에는 person_type이 있어야 한다"]
    expected_type = PersonType.CHILD if key.startswith("children[]") else PersonType.MEMBER
    if storage.person_type != expected_type:
        return [f"person_type은 {expected_type}여야 한다"]
    if key in ("children[]", "household_members"):
        return [] if storage.column is None else ["사람 행 자체에는 칼럼을 두지 않는다"]
    if not key.startswith(CHILD_PREFIX):
        return ["자녀·세대원 표의 칼럼은 children[] 하위 칸이어야 한다"]
    name = key.removeprefix(CHILD_PREFIX)
    expected = CHILD_COLUMN_ALIASES.get(name, name)
    if storage.column != expected:
        return [f"자녀 칸의 저장 칼럼은 {expected}여야 한다"]
    return []


def _list_condition_problems(condition: Condition, by_key: dict[str, CatalogColumn]) -> list[str]:
    problems: list[str] = []
    for comparison in _iter_comparisons(condition):
        target = by_key.get(comparison.column)
        if target is None:
            problems.append(f"노출 조건의 {comparison.column}이 카탈로그에 없다")
            continue
        problems += _list_comparison_problems(comparison, target)
    return problems


def _list_comparison_problems(comparison: Comparison, target: CatalogColumn) -> list[str]:
    value_type = target.value.type if target.value else None
    if comparison.op == ConditionOp.EQ:
        if value_type == ValueType.BOOL and not isinstance(comparison.value, bool):
            return [f"{target.key}는 BOOL이라 EQ 값도 true·false여야 한다"]
        return []
    if comparison.op == ConditionOp.CONTAINS_ANY:
        options = target.value.options if target.value else None
        if value_type not in CODE_TYPES or not isinstance(comparison.value, tuple):
            return [f"CONTAINS_ANY는 코드 칼럼과 코드 목록에 쓴다({target.key})"]
        unknown = set(comparison.value) - set(options or ())
        return [f"{target.key} 선택지에 없는 코드 {sorted(unknown)}"] if unknown else []
    if value_type != ValueType.DATE or comparison.value is not None:
        return [f"NOT_AFTER_TODAY는 값 없이 DATE 칼럼에 쓴다({target.key})"]
    return []


def _iter_comparisons(condition: Condition) -> Iterator[Comparison]:
    if isinstance(condition, Comparison):
        yield condition
        return
    children = condition.all_of if isinstance(condition, AllOf) else condition.any_of
    for child in children:
        yield from _iter_comparisons(child)


def _list_reference_problems(column: CatalogColumn, by_key: dict[str, CatalogColumn]) -> list[str]:
    problems: list[str] = []
    if column.derived_from is not None:
        if column.category not in (Category.DERIVED, Category.WORKPLACE_DERIVED):
            problems.append("계산 칼럼만 계산 재료를 둔다")
        missing = [k for k in column.derived_from.inputs if k not in by_key]
        if missing:
            problems.append(f"계산 재료 {missing}가 카탈로그에 없다")
    for answer in column.special_answers:
        missing = [k for k in answer.sets_states or {} if k not in by_key]
        if missing:
            problems.append(f"특수 답 「{answer.label}」이 바꾸는 {missing}가 카탈로그에 없다")
    if column.guide_text is not None and column.category != Category.DISQUALIFICATION:
        problems.append("안내 고정 문구는 결격 칼럼에만 둔다")
    unknown = set(column.unconfirmed) - UNCONFIRMABLE
    if unknown:
        problems.append(f"unconfirmed에 모르는 속성 {sorted(unknown)}")
    return problems

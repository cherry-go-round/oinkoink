"""카탈로그 안의 참조·일관성 검사. 칸 모양은 모델(`models.py`)이 막고, 여기서는 칼럼 사이를 본다."""

from __future__ import annotations

import re
from collections import Counter
from collections.abc import Iterator

from oinkoink_ai.catalog.models import (
    AllOf,
    CatalogColumn,
    CatalogQuestion,
    Category,
    ColumnCatalog,
    Comparison,
    Condition,
    ConditionOp,
    InputType,
    PersonType,
    QuestionTarget,
    RegionLevel,
    SaveScope,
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
# 세대원 행 하위 칸(-456). 같은 이름의 행 칼럼에 저장한다
MEMBER_PREFIX = "household_members[]."
# 세대원 행 칸을 묻는 질문의 대상. 따로 사는 부모와 그 밖의 세대원이 같은 칸을 쓴다
MEMBER_COLUMN_TARGETS = frozenset({QuestionTarget.PARENT, QuestionTarget.HOUSEHOLD_MEMBER})
NUMBER_TYPES = frozenset({ValueType.INT, ValueType.LONG, ValueType.DECIMAL})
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
    problems += list_question_problems(catalog)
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
    if key.startswith(MEMBER_PREFIX):
        name = key.removeprefix(MEMBER_PREFIX)
        return [] if storage.column == name else [f"세대원 칸의 저장 칼럼은 {name}여야 한다"]
    if not key.startswith(CHILD_PREFIX):
        return ["자녀·세대원 표의 칼럼은 children[]·household_members[] 하위 칸이어야 한다"]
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
    if comparison.op == ConditionOp.GT:
        if value_type not in NUMBER_TYPES or not isinstance(comparison.value, int):
            return [f"GT는 숫자 칼럼과 정수 값에 쓴다({target.key})"]
        return []
    if comparison.op == ConditionOp.EQ_NOTICE_REGION:
        if value_type != ValueType.STRING or comparison.value not in tuple(RegionLevel):
            return [f"EQ_NOTICE_REGION은 지역 칼럼과 SIDO·SIGUNGU에 쓴다({target.key})"]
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


# ---- 추가 질문(-454) ----------------------------------------------------------------------------

# 질문 입력 형식 → 받을 수 있는 칼럼 타입(명세 A23 「value 모양」)
INPUT_VALUE_TYPES: dict[InputType, frozenset[ValueType]] = {
    InputType.DATE: frozenset({ValueType.DATE}),
    InputType.NUMBER: frozenset({ValueType.INT}),
    InputType.YES_NO: frozenset({ValueType.BOOL}),
    InputType.SINGLE_CHOICE: frozenset({ValueType.ENUM}),
    InputType.MULTI_CHOICE: frozenset({ValueType.ENUM_LIST}),
    InputType.REGION: frozenset({ValueType.STRING}),
    InputType.LIST: frozenset({ValueType.LIST}),
    InputType.AMOUNT: frozenset({ValueType.LONG}),
}
# 추가 질문으로 묻는 분류. 검토 후보(2-4)·결격·계산·절차·기업에는 질문이 없어야 한다
QUESTIONED_CATEGORIES = frozenset({Category.ON_DEMAND, Category.NOTICE_SPECIFIC})
# BE가 실제 값으로 바꾸는 자리(-454 티켓 20번)
PLACEHOLDERS = frozenset(
    {"{공고 시·군}", "{시·도}", "{공고 지역}", "{부모}", "{세대원}", "{판정 조건}"}
)
QUESTION_CODE_PATTERN = re.compile(r"Q\d{2}-\d{1,2}p?")
PLACEHOLDER_PATTERN = re.compile(r"\{[^}]*\}")


def list_question_problems(catalog: ColumnCatalog) -> list[str]:
    """질문 사이·질문과 칼럼 사이 문제. 묻는 칼럼마다 질문이 있는지도 본다."""
    by_key = {c.key: c for c in catalog.columns}
    by_code = {q.code: q for q in catalog.questions}
    counts = Counter(q.code for q in catalog.questions)
    problems = [f"질문 {code}가 {n}번 나온다" for code, n in counts.items() if n > 1]
    for question in catalog.questions:
        problems += [
            f"{question.code}: {p}" for p in _list_one_question_problems(question, by_key, by_code)
        ]
    if catalog.questions:
        covered = {key for q in catalog.questions for key in _list_question_keys(q)}
        problems += [
            f"{c.key}: 묻는 칼럼인데 질문이 없다"
            for c in catalog.columns
            if c.category in QUESTIONED_CATEGORIES and c.key not in covered
        ]
    return problems


def _list_question_keys(question: CatalogQuestion) -> tuple[str, ...]:
    together = question.together.field_keys if question.together else ()
    return question.field_keys + together


def _list_one_question_problems(
    question: CatalogQuestion,
    by_key: dict[str, CatalogColumn],
    by_code: dict[str, CatalogQuestion],
) -> list[str]:
    problems: list[str] = []
    if not QUESTION_CODE_PATTERN.fullmatch(question.code):
        problems.append("질문 코드는 Figma 프레임 코드 모양(Q06-1, Q06-1p)이다")
    is_gate_frame = question.code.endswith("p")
    if not question.field_keys and not is_gate_frame and question.pending is None:
        problems.append("칼럼이 없는 질문은 선행(…p)이거나 칼럼 대기(pending)여야 한다")
    if question.field_keys and (is_gate_frame or question.pending is not None):
        problems.append("선행(…p)·칼럼 대기 질문에는 칼럼을 두지 않는다")
    if is_gate_frame and question.gate is None:
        problems.append("선행(…p) 질문인데 gate가 없다")
    columns: list[CatalogColumn] = []
    for key in question.field_keys:
        column = by_key.get(key)
        if column is None:
            problems.append(f"칼럼 {key}가 카탈로그에 없다")
        elif column.category not in QUESTIONED_CATEGORIES:
            problems.append(f"칼럼 {key}는 {column.category}라 묻지 않는다")
        else:
            columns.append(column)
    problems += _list_input_type_problems(question, columns)
    problems += _list_question_scope_problems(question, columns)
    problems += _list_field_problems(question)
    problems += _list_gate_problems(question, by_code, columns)
    problems += _list_together_problems(question, by_key, columns)
    if question.shown_when is not None:
        problems += _list_condition_problems(question.shown_when, by_key)
    # 질문 표시 조건과 첫 칼럼의 노출 조건은 같아야 한다.
    # 둘째 칸 시·군·구는 시·도를 고른 뒤라 보지 않는다
    if columns and question.gate_of is None and columns[0].shown_when != question.shown_when:
        problems.append(f"표시 조건이 칼럼 {columns[0].key}의 노출 조건과 다르다")
    for text in (question.title, question.reason, question.separate_title or ""):
        unknown = set(PLACEHOLDER_PATTERN.findall(text)) - PLACEHOLDERS
        if unknown:
            problems.append(f"모르는 자리 표시자 {sorted(unknown)}")
    return problems


def _list_input_type_problems(question: CatalogQuestion, columns: list[CatalogColumn]) -> list[str]:
    allowed = INPUT_VALUE_TYPES[question.input_type]
    problems: list[str] = []
    for column in columns:
        value = column.value
        if value is None or value.type not in allowed:
            got = value.type if value else None
            problems.append(f"입력 형식 {question.input_type}로 {column.key}({got})를 받을 수 없다")
        elif question.input_type in (InputType.SINGLE_CHOICE, InputType.MULTI_CHOICE) and not (
            value.options and value.option_labels
        ):
            problems.append(f"고르기 질문인데 {column.key}에 선택지·문구가 없다")
    if len(columns) > 1 and question.input_type != InputType.REGION:
        problems.append("칼럼 둘 이상은 지역(시·도+시·군·구) 질문만 받는다")
    if question.code.endswith("p") and question.input_type != InputType.YES_NO:
        problems.append("칼럼 없는 선행(…p)은 예/아니오다")
    return problems


def _list_question_scope_problems(
    question: CatalogQuestion, columns: list[CatalogColumn]
) -> list[str]:
    problems: list[str] = []
    for column in columns:
        notice_only = column.category == Category.NOTICE_SPECIFIC
        expected = SaveScope.NOTICE_ONLY if notice_only else SaveScope.PROFILE
        if question.save_scope != expected:
            problems.append(f"{column.key}는 저장 범위가 {expected}다")
    if columns and columns[0].key.startswith(MEMBER_PREFIX):
        if question.target not in MEMBER_COLUMN_TARGETS:
            problems.append("세대원 행 칸은 부모·세대원 질문만 묻는다")
    elif columns and columns[0].subject is not None and question.target != columns[0].subject:
        problems.append(f"대상은 칼럼 subject({columns[0].subject})와 같다")
    return problems


def _list_together_problems(
    question: CatalogQuestion,
    by_key: dict[str, CatalogColumn],
    columns: list[CatalogColumn],
) -> list[str]:
    """같은 등본 묶음(-456): 따로 사는 가족 칸(세대원 행)과 짝인 본인 표 묶음 칼럼."""
    together = question.together
    if together is None:
        return []
    problems: list[str] = []
    if question.target not in MEMBER_COLUMN_TARGETS:
        problems.append("묶음 질문은 부모·세대원 질문에만 둔다")
    if any(not c.key.startswith(MEMBER_PREFIX) for c in columns):
        problems.append("묶음 질문의 field_keys는 세대원 행 칸(household_members[])이다")
    if len(together.field_keys) != len(question.field_keys):
        problems.append("묶음 칼럼은 field_keys와 같은 수다")
    targets: list[CatalogColumn] = []
    for key in together.field_keys:
        column = by_key.get(key)
        if column is None:
            problems.append(f"묶음 칼럼 {key}가 카탈로그에 없다")
        elif (
            column.category != Category.ON_DEMAND
            or column.storage is None
            or (column.storage.table not in PROFILE_TABLES)
        ):
            problems.append(f"묶음 칼럼 {key}는 본인 표의 ON_DEMAND 칼럼이다")
        else:
            targets.append(column)
            if column.subject != question.target:
                problems.append(f"묶음 칼럼 {key}의 subject는 질문 대상과 같다")
    problems += _list_input_type_problems(question, targets)
    for target, column in zip(targets, columns, strict=False):
        if target.value != column.value:
            problems.append(f"묶음 칼럼 {target.key}의 값 형식이 {column.key}와 다르다")
    return problems


def _list_field_problems(question: CatalogQuestion) -> list[str]:
    if not question.fields:
        return []
    problems: list[str] = []
    if tuple(f.key for f in question.fields) != question.field_keys:
        problems.append("fields의 key는 field_keys와 같은 순서로 둔다")
    for field in question.fields:
        if (field.region_level is not None) != (question.input_type == InputType.REGION):
            problems.append(
                "지역 단계(region_level)는 지역 질문의 칸에만, 지역 질문 칸에는 반드시 둔다"
            )
    return problems


def _list_gate_problems(
    question: CatalogQuestion,
    by_code: dict[str, CatalogQuestion],
    columns: list[CatalogColumn],
) -> list[str]:
    problems: list[str] = []
    gate = question.gate
    if gate is not None:
        for code in gate.dependents:
            dependent = by_code.get(code)
            if dependent is None:
                problems.append(f"뒤 질문 {code}가 없다")
            elif dependent.gate_of != question.code:
                problems.append(f"뒤 질문 {code}의 gate_of가 {question.code}가 아니다")
        if question.input_type == InputType.YES_NO:
            if any(not isinstance(v, bool) for v in gate.opens_on):
                problems.append("예/아니오 선행의 opens_on은 true·false다")
        else:
            value = columns[0].value if columns else None
            unknown = {str(v) for v in gate.opens_on} - set(value.options or () if value else ())
            if unknown:
                problems.append(f"opens_on {sorted(unknown)}가 선택지에 없다")
    if question.gate_of is not None:
        opener = by_code.get(question.gate_of)
        if opener is None or opener.gate is None or question.code not in opener.gate.dependents:
            problems.append(f"선행 {question.gate_of}의 뒤 질문 목록에 없다")
    return problems

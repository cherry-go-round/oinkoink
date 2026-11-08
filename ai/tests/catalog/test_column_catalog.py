"""컬럼 카탈로그 파일: 확정본 개수·B1 저장 위치·참조 검사·BE 복사본(S15P31A303-413·-446)."""

from collections import Counter
from typing import Any

import pytest

from oinkoink_ai.catalog import (
    Category,
    ColumnCatalog,
    get_column_catalog,
    list_catalog_problems,
    read_catalog_json,
)
from oinkoink_ai.catalog.export import BACKEND_COPY_PATH, dump_backend_copy
from oinkoink_ai.catalog.models import AnswerState, Comparison, StorageTable, ValueType


def test_catalog_loads_without_problems() -> None:
    catalog = get_column_catalog()

    assert catalog.catalog_version == "1.2.1"
    # 확정본 200개 + 사람별·묶음·배우자 소득·자산·자동차·주택 15개(-456)
    # + 배우자 거주·근무지 시·도 계산 칸 2개(501)
    assert len(catalog.columns) == 217


def test_section_counts_match_confirmed_catalog() -> None:
    # 노션 「컬럼 카탈로그 상세 정리본」 2026-11-04 확정본의 절별 개수. 2-1은 -456 15개를 더했다.
    # 2-4 income_work_period는 -495에서 2-2로 옮겼다
    counts = Counter(c.section for c in get_column_catalog().columns)
    onboarding = sum(counts[f"{n}/8"] for n in range(1, 9))

    assert onboarding == 32
    assert [counts[s] for s in ("2-1", "2-2", "2-3", "2-4")] == [40, 50, 9, 6]
    assert [counts["3"], counts["4"]] == [10, 9]
    assert [counts[s] for s in ("5-1", "5-2", "5-3", "5-4")] == [38, 2, 13, 8]  # 5-1에 501 2개


def test_storage_counts_match_b1() -> None:
    # -281 프로필 표: basic 29 · extra 47(2-1·2-3 29 + 2-4 7 + -456 11) · checklist 49
    # · 자녀·세대원 12(-456 세대원 칸 4)
    # · 공고 전용 10 · 저장 안 함 70(결격·계산·절차·기업. 501 배우자 시·도 계산 2개 포함)
    counts = Counter(c.storage.table if c.storage else None for c in get_column_catalog().columns)

    assert counts == {
        StorageTable.MEMBER_PROFILE_BASIC: 29,
        StorageTable.MEMBER_PROFILE_EXTRA: 47,
        StorageTable.MEMBER_PROFILE_CHECKLIST: 49,
        StorageTable.MEMBER_HOUSEHOLD_PERSON: 12,
        StorageTable.NOTICE_SPECIFIC_RESPONSE: 10,
        None: 70,
    }


def test_review_candidates_follow_profile_tables() -> None:
    # 확정본 2-4 후보는 묻지 않는 검토 후보다(-447에서 -446의 ON_DEMAND 이동을 되돌림).
    # income_work_period는 -495에서 필요할 때 받는 정보로 옮겨 6개가 남았다.
    # -281이 member_profile_extra에 칼럼을 만들었으므로 저장 위치·타입은 마이그레이션과 같게 남긴다
    catalog = get_column_catalog()
    columns = [c for c in catalog.columns if c.section == "2-4"]

    assert {c.key: c.value.type for c in columns} == {
        "rent_to_income_ratio": ValueType.DECIMAL,
        "dependent_siblings": ValueType.INT,
        "household_income_recognized_amount": ValueType.LONG,
        "parents_family_status": ValueType.ENUM,
        "is_private_rental_lessee": ValueType.BOOL,
        "household_real_estate_value": ValueType.LONG,
    }
    for column in columns:
        assert column.category == Category.REVIEW_CANDIDATE
        assert column.storage.table == StorageTable.MEMBER_PROFILE_EXTRA
        assert column.storage.column == column.key
    # 필요할 때 받는 정보는 2-1·2-2·2-3의 83개 + -456 15개 + -495 1개다
    assert len(catalog.list_columns(Category.ON_DEMAND)) == 99
    # 묻지 않으므로 선택지를 정하지 않는다(초안은 -447 결과 문서)
    assert catalog.get_column("parents_family_status").value.options is None


def test_onboarding_conditions_follow_catalog_text() -> None:
    catalog = get_column_catalog()

    # 3-1-3 노출 조건 「3-1-2 = 네」
    assert catalog.get_column("spouse_monthly_income").shown_when == Comparison(
        column="spouse_has_income", op="EQ", value=True
    )
    # 5-2 「1-4 = 네 또는 3-1 = 네」
    shown = catalog.get_column("household_member_owns_house").shown_when
    assert [c.column for c in shown.any_of] == [
        "has_co_registered_members",
        "is_married_or_engaged",
    ]
    # 예비부부 → marriage_date NOT_APPLICABLE
    engaged = catalog.get_column("is_engaged").special_answers[0]
    assert engaged.sets_states == {"marriage_date": AnswerState.NOT_APPLICABLE}
    # 7-1 「해당 없음」 = 빈 목록 NOT_APPLICABLE, 7-2 「없음」 = 빈 목록 ANSWERED
    welfare = catalog.get_column("welfare_qualifications")
    assert len(welfare.value.options) == 7
    assert welfare.special_answers[0].state == AnswerState.NOT_APPLICABLE
    assert catalog.get_column("registered_disabled_relations").special_answers[0].value == ()


def test_map_and_child_columns_follow_b1_exceptions() -> None:
    catalog = get_column_catalog()

    counts = catalog.get_column("co_registered_counts").storage
    assert counts.map_columns == {
        "PARENT": "parent_count",
        "GRANDPARENT": "grandparent_count",
        "SPOUSE_PARENT_OR_GRANDPARENT": "spouse_parent_or_grandparent_count",
        "GRANDCHILD": "grandchild_count",
    }
    assert catalog.get_column("children[].child_birth_date").storage.column == "birth_date"


def test_onboarding_derived_columns_have_inputs() -> None:
    catalog = get_column_catalog()
    derived = [c for c in catalog.list_columns(Category.DERIVED) if c.derived_from]

    assert {c.key for c in derived} == {
        "has_dual_income",
        "household_size",
        "children[].is_fetus",
        "subscription_join_period_months",
        "recipient_benefit_types",
        "is_near_poor",
        "is_single_parent_support_target",
        "household_has_registered_disabled",
        "spouse_residence_sido",  # 501: 배우자 시·군·구의 시·도 부분
        "spouse_workplace_sido",
    }


ONBOARDING_CODE_COLUMNS = {
    "co_registered_relations",
    "welfare_qualifications",
    "registered_disabled_relations",
}
# -447이 비워 둔 코드 칼럼 6개 중 4개는 추가 질문 엑셀의 선택지로 코드를 제안했다(-454 D5, 제안값).
# 나머지 2개는 질문이 숫자·예/아니오라 타입을 INT·BOOL로 바꿨다
XLSX_PROPOSED_OPTIONS = {
    "non_housing_residence_type",
    "vulnerable_housing_type",
    "joblink_identity_type",
    "redevelopment_priority_rank",
}


def test_code_column_options_have_labels() -> None:
    code_columns = [
        c
        for c in get_column_catalog().columns
        if c.value and c.value.type in (ValueType.ENUM, ValueType.ENUM_LIST)
    ]
    # 묻는 2절·공고 전용 코드 칼럼. 검토 후보 parents_family_status는 묻지 않아 빠진다
    asked = (Category.ON_DEMAND, Category.NOTICE_SPECIFIC)
    drafts = [c for c in code_columns if c.category in asked]

    assert len(drafts) == 16
    assert {c.key for c in code_columns} - {c.key for c in drafts} == ONBOARDING_CODE_COLUMNS | {
        "parents_family_status"
    }
    for column in drafts:
        # -447 선택지는 지영 확인을 마쳐 확정이고(11/05), 엑셀 초안 선택지는 제안값으로 남는다
        proposed = column.key in XLSX_PROPOSED_OPTIONS
        assert ("value" in column.unconfirmed) == proposed, column.key
        assert tuple(column.value.option_labels) == column.value.options, column.key
    assert all(c.value.options for c in drafts)
    # 확정한 칼럼은 모두 프로필 표 12개다. DB 허용 값 CHECK 대상이다(BE 마이그레이션 테스트)
    confirmed = [c for c in drafts if c.key not in XLSX_PROPOSED_OPTIONS]
    assert len(confirmed) == 12
    assert all(c.category == Category.ON_DEMAND for c in confirmed)
    assert (
        "special_answers"
        not in get_column_catalog().get_column("parents_recipient_status").unconfirmed
    )


def test_none_answer_is_answered() -> None:
    # 「해당 없음」은 대상은 있고 해당 속성이 없다는 답이라 ANSWERED다(-270 D5, -447).
    # 하나 고르는 칼럼은 코드 NONE, 여러 개 고르는 칼럼은 빈 목록 특수 답으로 둔다
    catalog = get_column_catalog()
    single = {
        c.key for c in catalog.columns if c.value and c.value.options and "NONE" in c.value.options
    }

    assert single == {
        "rental_move_reason",
        "national_merit_injury_grade",
        "minor_head_exception_type",
        "long_term_care_grade",
        "redevelopment_priority_rank",
    }
    for key in single:
        column = catalog.get_column(key)
        assert column.value.type == ValueType.ENUM
        assert column.value.option_labels["NONE"] == "해당 없음"
    none_answer = catalog.get_column("parents_recipient_status").special_answers[0]
    assert (none_answer.label, none_answer.value, none_answer.state) == (
        "해당 없음",
        (),
        AnswerState.ANSWERED,
    )


def test_proposals_are_marked_unconfirmed() -> None:
    # 확정본에 타입이 없는 2절·공고 전용 칼럼은 값 형식이 제안값이다(2-4 검토 후보는 -281 DB 타입).
    # 예외: 선택지를 확인한 코드 칼럼 12개(-447)는 확정이다
    proposed_categories = (
        Category.ON_DEMAND,
        Category.REVIEW_CANDIDATE,
        Category.NOTICE_SPECIFIC,
    )
    for column in get_column_catalog().columns:
        confirmed_codes = (
            column.category == Category.ON_DEMAND
            and bool(column.value and column.value.options)
            and column.key not in XLSX_PROPOSED_OPTIONS
        )
        proposed = column.category in proposed_categories and not confirmed_codes
        assert ("value" in column.unconfirmed) == proposed, column.key


def _catalog_with(change: Any) -> ColumnCatalog:
    data = read_catalog_json()
    change(data["columns"])
    return ColumnCatalog.model_validate(data)


def _find(columns: list[dict[str, Any]], key: str) -> dict[str, Any]:
    return next(c for c in columns if c["key"] == key)


@pytest.mark.parametrize(
    ("change", "expected"),
    [
        (lambda cs: None, None),  # 고치지 않으면 문제 없음
        (lambda cs: cs.append(dict(cs[0])), "key가 2번 나온다"),
        (lambda cs: _find(cs, "spouse_monthly_income").update(section="2-1"), "분류"),
        (
            lambda cs: _find(cs, "spouse_monthly_income")["shown_when"].update(column="nope"),
            "카탈로그에 없다",
        ),
        (
            lambda cs: _find(cs, "co_registered_counts")["shown_when"].update(value=["ALIEN"]),
            "선택지에 없는 코드",
        ),
        (
            lambda cs: _find(cs, "owns_house")["storage"].update(column="owns_house_self"),
            "key와 다르다",
        ),
        (
            lambda cs: _find(cs, "has_dual_income")["derived_from"].update(inputs=["nope"]),
            "계산 재료",
        ),
        (
            lambda cs: _find(cs, "nationality_status").update(
                storage={"table": "member_profile_basic", "column": "nationality_status"}
            ),
            "저장 위치가 있다",
        ),
        (
            lambda cs: _find(cs, "disability_severity")["value"].update(
                options=["SEVERE", "not_severe"],
                option_labels={"SEVERE": "심한", "not_severe": "심하지 않은"},
            ),
            "대문자 SNAKE_CASE",
        ),
        (
            lambda cs: _find(cs, "disability_severity")["value"].update(
                option_labels={"SEVERE": "장애의 정도가 심한 장애인"}
            ),
            "선택지 문구의 키",
        ),
        (
            lambda cs: _find(cs, "parents_recipient_status")["special_answers"][0].update(
                value=["NONE"]
            ),
            "선택지에 없다",
        ),
    ],
)
def test_checks_catch_broken_catalog(change: Any, expected: str | None) -> None:
    problems = list_catalog_problems(_catalog_with(change))

    if expected is None:
        assert problems == []
    else:
        assert any(expected in p for p in problems), problems


def test_backend_copy_matches_source() -> None:
    committed = BACKEND_COPY_PATH.read_text(encoding="utf-8")

    # 다르면 `uv run python -m oinkoink_ai.catalog.export`로 다시 만든다
    assert committed == dump_backend_copy()

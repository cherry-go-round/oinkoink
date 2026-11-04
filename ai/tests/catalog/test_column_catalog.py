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

    assert catalog.catalog_version == "1.0.1"
    assert len(catalog.columns) == 200


def test_section_counts_match_confirmed_catalog() -> None:
    # 노션 「컬럼 카탈로그 상세 정리본」 2026-11-04 확정본의 절별 개수
    counts = Counter(c.section for c in get_column_catalog().columns)
    onboarding = sum(counts[f"{n}/8"] for n in range(1, 9))

    assert onboarding == 32
    assert [counts[s] for s in ("2-1", "2-2", "2-3", "2-4")] == [25, 49, 9, 7]
    assert [counts["3"], counts["4"]] == [10, 9]
    assert [counts[s] for s in ("5-1", "5-2", "5-3", "5-4")] == [36, 2, 13, 8]


def test_storage_counts_match_b1() -> None:
    # -281 프로필 표: basic 29 · extra 36(2-1·2-3 29 + 2-4 7) · checklist 49 · 자녀·세대원 8
    # · 공고 전용 10 · 저장 안 함 68(결격·계산·절차·기업)
    counts = Counter(c.storage.table if c.storage else None for c in get_column_catalog().columns)

    assert counts == {
        StorageTable.MEMBER_PROFILE_BASIC: 29,
        StorageTable.MEMBER_PROFILE_EXTRA: 36,
        StorageTable.MEMBER_PROFILE_CHECKLIST: 49,
        StorageTable.MEMBER_HOUSEHOLD_PERSON: 8,
        StorageTable.NOTICE_SPECIFIC_RESPONSE: 10,
        None: 68,
    }


def test_review_candidates_follow_profile_tables() -> None:
    # 확정본 2-4 후보 7개는 -281이 member_profile_extra에 저장한다. 타입은 -281 마이그레이션과 같다
    columns = [c for c in get_column_catalog().columns if c.section == "2-4"]

    assert {c.key: c.value.type for c in columns} == {
        "rent_to_income_ratio": ValueType.DECIMAL,
        "dependent_siblings": ValueType.INT,
        "household_income_recognized_amount": ValueType.LONG,
        "income_work_period": ValueType.INT,
        "parents_family_status": ValueType.ENUM,
        "is_private_rental_lessee": ValueType.BOOL,
        "household_real_estate_value": ValueType.LONG,
    }
    for column in columns:
        assert column.category == Category.ON_DEMAND
        assert column.storage.table == StorageTable.MEMBER_PROFILE_EXTRA
        assert column.storage.column == column.key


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
    }


def test_proposals_are_marked_unconfirmed() -> None:
    # 확정본에 타입이 없는 2절·공고 전용 칼럼은 값 형식이 제안값이다
    for column in get_column_catalog().columns:
        proposed = column.category in (Category.ON_DEMAND, Category.NOTICE_SPECIFIC)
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

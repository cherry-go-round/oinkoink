"""출생자녀 가산의 기준일 전 미성년 자녀 축(P6b, 641). 모양은 GH 장기전세 의정부 B08(619 GLJ-16)."""

import json
from pathlib import Path

from oinkoink_ai.schema.models import HouseholdScope, LookupTable, Rule
from oinkoink_ai.validate.birth_children import PRIOR_AXIS, add_prior_minor_axis

SAMPLE = Path(__file__).parents[1] / "fixtures" / "extraction_samples" / "jeju-youth-purchase.json"
NV = json.loads(SAMPLE.read_text("utf-8"))["rule"][0]["notice_version_id"]
TRIGGER = (
    "※ 출산자녀는 ’23.3.28. 이후 출산한 미성년자녀(입양자녀 및 태아 포함)를 의미하며, "
    "기준일 이후 출산 자녀가 있는 경우에는 "
    "기준일 이전 출생한 기존 미성년자녀도 포함하여 최대 2자녀로 인정"
)
TEXTS = {"C-1-0045": "소득 기준 표", "C-1-0048": TRIGGER}
POST = "HS-1-B08-03"
TOGETHER = {"cmp": "==", "left": {"member": "is_resident_together"}, "right": {"const": True}}
BORN_AFTER = {"cmp": ">=", "left": {"member": "birth_date"}, "right": {"const": "2023-03-28"}}
HOUSEHOLD = {"derived": "household_size", "scope": "HS-1-B08-01"}
BIRTHS = {"agg": "count", "member": "birth_date", "scope": POST}
INCOME_CELLS = {"3|0": 5717900, "3|1": 6534743, "3|2": 7351586, "4|0": 6161541,
                "4|1": 7041762, "4|2": 7921982, "4|3": 7921982}  # fmt: skip


def _scope(scope_id: str, condition: dict) -> HouseholdScope:
    return HouseholdScope.model_validate(
        {
            "household_scope_id": scope_id,
            "notice_version_id": NV,
            "item": "COMMON",
            "members": [{"relation": "CHILD", "condition": condition}],
            "source_label": "'23.3.28. 이후 출생 자녀",
            "evidence_clause_ids": ["C-1-0045"],
            "natural_key": f"GENERAL|COMMON|CHILD|{scope_id}",
        }
    )


def _table(table_id: str, axes: list[tuple[str, list]], cells: dict) -> LookupTable:
    return LookupTable.model_validate(
        {
            "lookup_table_id": table_id,
            "notice_version_id": NV,
            "table_kind": "INCOME_THRESHOLD",
            "source_clause_ids": ["C-1-0045"],
            "axes": [{"name": name, "values": values} for name, values in axes],
            "cells": cells,
            "unit": "KRW/month",
            "origin": "IN_NOTICE",
            "source_label": "소득 기준(70%)",
            "evidence_clause_ids": ["C-1-0045"],
            "natural_key": f"INCOME_THRESHOLD|{table_id}",
        }
    )


def _rule(rule_id: str, key: dict, table_id: str = "LT-1-B08-01") -> Rule:
    data = json.loads(SAMPLE.read_text("utf-8"))["rule"][0]
    condition = {
        "cmp": "<=",
        "left": {"agg": "sum", "member": "monthly_income", "scope": "HS-1-B08-01"},
        "right": {"lookup": table_id, "key": key},
    }
    return Rule.model_validate(data | {"rule_id": rule_id, "condition": condition})


def _gh_income() -> tuple[list[Rule], list[HouseholdScope], list[LookupTable]]:
    rules = [_rule("R-1-B08-01", {"household_size": HOUSEHOLD, "birth_count": BIRTHS})]
    scopes = [_scope(POST, {"all": [BORN_AFTER, TOGETHER]})]
    tables = [
        _table("LT-1-B08-01", [("household_size", [3, 4]), ("birth_count", [0, 1, 2, 3])],
               INCOME_CELLS)
    ]  # fmt: skip
    return rules, scopes, tables


def _key(rule: Rule) -> dict:
    return rule.model_dump(mode="json", by_alias=True)["condition"]["right"]["key"]


def test_prior_minor_child_counts_toward_two() -> None:
    """GLJ-16: 2020년생 + 2024년생 4인 → 기준일 이후 1명이지만 2자녀 칸(+20%)."""
    result = add_prior_minor_axis(*_gh_income(), TEXTS)

    (table,) = result.lookup_tables
    assert [a.name for a in table.axes] == ["household_size", "birth_count", PRIOR_AXIS]
    assert table.cells["4|1|1"] == INCOME_CELLS["4|2"]  # 1 + 기준일 전 1 = 2자녀
    assert table.cells["4|1|3"] == INCOME_CELLS["4|2"]  # 최대 2자녀
    assert table.cells["4|1|0"] == INCOME_CELLS["4|1"]
    assert table.cells["4|0|2"] == INCOME_CELLS["4|0"]  # 기준일 이후 0명이면 가산 없음(GLJ-07)
    assert table.cells["4|3|1"] == INCOME_CELLS["4|3"]
    assert "C-1-0048" in table.evidence_clause_ids
    assert _key(result.rules[0])[PRIOR_AXIS] == {
        "agg": "count", "member": "birth_date", "scope": POST + "-PRIOR"
    }  # fmt: skip
    assert result.marks


def test_prior_scope_counts_minors_born_before_base_date() -> None:
    result = add_prior_minor_axis(*_gh_income(), TEXTS)

    prior = next(s for s in result.household_scopes if s.household_scope_id == POST + "-PRIOR")
    condition = prior.model_dump(mode="json", by_alias=True)["members"][0]["condition"]["all"]
    assert condition[0] == {
        "cmp": "<", "left": {"member": "birth_date"}, "right": {"const": "2023-03-28", "unit": None}
    }  # fmt: skip
    assert condition[1]["left"]["date_diff"]["from"] == {"member": "birth_date"}
    assert condition[1]["right"]["const"] == 19
    assert condition[2]["left"] == {"member": "is_resident_together"}  # 같은 세대 조건 유지
    assert "C-1-0048" in prior.evidence_clause_ids


def test_cells_missing_in_source_are_not_made() -> None:
    """원래 표에 없는 조합(2인 가구에 자녀 셋)은 만들지 않는다."""
    rules, scopes, _ = _gh_income()
    table = _table("LT-1-B08-01", [("household_size", [2]), ("birth_count", [0, 1])],
                   {"2|0": 4693016, "2|1": 5279643})  # fmt: skip

    (expanded,) = add_prior_minor_axis(rules, scopes, [table], TEXTS).lookup_tables

    assert expanded.cells["2|1|0"] == 5279643
    assert "2|1|1" not in expanded.cells  # 2인에 자녀 셋은 없다(원래 2|2 칸도 없음)


def test_without_phrase_nothing_changes() -> None:
    rules, scopes, tables = _gh_income()

    result = add_prior_minor_axis(rules, scopes, tables, {"C-1-0045": "소득 기준 표"})

    assert result.lookup_tables == tables and result.rules == rules
    assert result.household_scopes == scopes
    assert not result.marks


def test_table_with_prior_axis_is_left_alone() -> None:
    """SH(488)처럼 이미 기준일 전 미성년 자녀 세대범위로 찾는 표는 그대로다."""
    before = {"cmp": "<", "left": {"member": "birth_date"}, "right": {"const": "2023-03-28"}}
    prior_count = {"agg": "count", "member": "birth_date", "scope": "HS-1-B08-09"}
    rules = [_rule("R-1-B08-01", {"birth_count": BIRTHS, "before": prior_count})]
    scopes = [_scope(POST, {"all": [BORN_AFTER, TOGETHER]}), _scope("HS-1-B08-09", before)]
    tables = [_table("LT-1-B08-01", [("birth_count", [0, 1]), ("before", [0, 1])], {"0|0": 1})]

    result = add_prior_minor_axis(rules, scopes, tables, TEXTS)

    assert result.lookup_tables == tables and result.rules == rules
    assert len(result.household_scopes) == 2


def test_constant_birth_key_gets_zero_prior_key() -> None:
    """같은 표를 상수 키로 찾는 갈래(세대원 본인 기준 등)는 새 축 키가 0이다."""
    rules, scopes, tables = _gh_income()
    rules.append(_rule("R-1-B08-02", {"household_size": {"const": 1}, "birth_count": {"const": 0}}))

    result = add_prior_minor_axis(rules, scopes, tables, TEXTS)

    assert _key(result.rules[1])[PRIOR_AXIS] == {"const": 0, "unit": None}


def test_table_form_phrase_also_triggers() -> None:
    """GH 표 머리말 꼴: 「'23년 3월 28일 전에 출생한 자녀가 있는 경우(+20%)」."""
    texts = {"C-1-0045": "‘23 년 3 월 28 일 전에 출생한 자녀가 있는 경우 : +20%p"}

    result = add_prior_minor_axis(*_gh_income(), texts)

    assert PRIOR_AXIS in [a.name for a in result.lookup_tables[0].axes]


def test_two_persons_phrase_also_triggers() -> None:
    """LH 다자녀 매입임대 꼴: 「기존 미성년 자녀도 포함하여 최대 2인 자녀로 인정」(653)."""
    texts = {
        "C-1-0045": "소득 기준 표",
        "C-1-0048": "기준일 이후 출산 자녀가 있는 경우에는 기준일 이전 출생한 "
        "기존 미성년 자녀도 포함하여 최대 2인 자녀로 인정합니다.",
    }

    result = add_prior_minor_axis(*_gh_income(), texts)

    assert PRIOR_AXIS in [a.name for a in result.lookup_tables[0].axes]

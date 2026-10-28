"""스키마 ver1.2 모델이 4.5 예시를 받고, 문법·값 목록에 어긋난 입력을 거절하는지 검사한다."""

import copy
import json
from pathlib import Path
from typing import Any

import pytest
from pydantic import BaseModel, ValidationError

from oinkoink_ai.schema import ExtractionResult
from oinkoink_ai.schema.models import DocRequirement, DuplicateRestriction, NoticeVersion, Rule

EXAMPLE_DIR = Path(__file__).parents[1] / "fixtures" / "schema_examples"
# 4.5 예시 → 모델. 공고 행동·공급 배정 예시는 JSON이 없어 222 샘플 검사가 대신한다
EXAMPLES: dict[str, type[BaseModel]] = {
    "rule-m08-rank2.json": Rule,
    "rule-sh428-youth-income.json": Rule,
    "doc-requirement-subscription-account.json": DocRequirement,
    "duplicate-restriction-m08.json": DuplicateRestriction,
}

NOTICE_VERSION = {
    "notice_version_id": "NV-T-1",
    "notice_id": "N-T",
    "version_no": 1,
    "is_current": True,
    "agency": "LH",
    "source_notice_ids": ["2015122300020842"],
    "source_post_key": "03:2015122300020842",
    "post_url": "https://apply.lh.or.kr/lhapply/apply/wt/wrtanc/selectWrtancInfo.do?panId=2015122300020842",
    "post_status": "ACTIVE",
    "grouping_basis": "NONE",
    "title": "테스트 공고",
    "supply_frame": "UNIT",
    "legal_type": "PURCHASE",
    "product_key": "LH|PURCHASE|청년매입임대",
    "doc_table_status": "PRESENT",
    "notice_date": "2026-10-02",
    "notice_date_certainty": "CONFIRMED",
    "collect_status": "COMPLETE",
    "processing_status": "COMPLETE",
    "is_revision": False,
    "schema_version": "1.2",
    "rule_revision": 0,
}


def load_example(name: str) -> dict[str, Any]:
    return json.loads((EXAMPLE_DIR / name).read_text(encoding="utf-8"))


def test_examples_cover_fixture_dir() -> None:
    assert {p.name for p in EXAMPLE_DIR.glob("*.json")} == set(EXAMPLES)


@pytest.mark.parametrize("name", sorted(EXAMPLES))
def test_example_passes_and_round_trips(name: str) -> None:
    data = load_example(name)

    model = EXAMPLES[name].model_validate(data)

    assert model.model_dump(mode="json", exclude_unset=True) == data


def test_notice_version_passes() -> None:
    model = NoticeVersion.model_validate(NOTICE_VERSION)

    assert model.model_dump(mode="json", exclude_unset=True) == NOTICE_VERSION


def _set_path(data: dict[str, Any], path: tuple[Any, ...], value: Any) -> dict[str, Any]:
    changed = copy.deepcopy(data)
    target = changed
    for key in path[:-1]:
        target = target[key]
    target[path[-1]] = value
    return changed


RULE_REJECTS = {
    "소문자 코드값": (("stage",), "apply"),
    "모르는 필드": (("unknown_field",), 1),
    "id 접두사": (("apply_track_id",), "AR-M08-youth-general"),
    "모르는 노드": (("condition",), {"xor": []}),
    "모르는 피연산자": (("condition", "all", 1, "left"), {"income": "monthly_income"}),
    "피연산자에 모르는 키": (("base_date",), {"notice": "notice_date", "offset": 1}),
    "문자 상수에 unit": (("condition", "all", 1, "right"), {"const": "많음", "unit": "KRW"}),
    "모르는 비교 연산자": (("condition", "all", 0, "cmp"), "=<"),
    "빈 all": (("condition",), {"all": []}),
    "근거 조항 없음": (("evidence_clause_ids",), []),
    "SELF_CHECK인데 condition 있음": (("method",), "SELF_CHECK"),
    "UNRESOLVED인데 실패 사유 없음": (("validation_status",), "UNRESOLVED"),
}


@pytest.mark.parametrize("case", sorted(RULE_REJECTS))
def test_rule_rejects_invalid_input(case: str) -> None:
    path, value = RULE_REJECTS[case]
    data = _set_path(load_example("rule-m08-rank2.json"), path, value)

    with pytest.raises(ValidationError):
        Rule.model_validate(data)


def test_rule_self_check_needs_question() -> None:
    data = load_example("rule-m08-rank2.json")
    del data["condition"]
    data["method"] = "SELF_CHECK"

    with pytest.raises(ValidationError, match="self_check_question"):
        Rule.model_validate(data)

    data["self_check_question"] = "본인과 부모의 소득이 기준 이하인가요?"
    assert Rule.model_validate(data).condition is None


@pytest.mark.parametrize(
    ("field", "value", "needed"),
    [
        ("processing_status", "FAILED", "processing_failure_detail"),
        ("is_revision", True, "revision_reason"),
        ("schema_version", "1.1", "schema_version"),
    ],
)
def test_notice_version_rejects_missing_conditional_field(
    field: str, value: Any, needed: str
) -> None:
    data = {**NOTICE_VERSION, field: value}

    with pytest.raises(ValidationError, match=needed):
        NoticeVersion.model_validate(data)


def test_not_and_in_keys_round_trip_by_alias() -> None:
    data = load_example("rule-m08-rank2.json")
    data["condition"] = {
        "not": {"in": {"selected": "supply_class"}, "set": ["PRIORITY", "VULNERABLE"]}
    }
    data["base_date"] = {"context": "apply_date"}

    model = Rule.model_validate(data)

    assert model.model_dump(mode="json", exclude_unset=True) == data


def test_extraction_result_needs_exactly_one_notice_version() -> None:
    assert ExtractionResult.model_validate({"notice_version": [NOTICE_VERSION]})
    for rows in ([], [NOTICE_VERSION, NOTICE_VERSION]):
        with pytest.raises(ValidationError):
            ExtractionResult.model_validate({"notice_version": rows})


def test_extraction_result_rejects_unknown_object() -> None:
    with pytest.raises(ValidationError):
        ExtractionResult.model_validate(
            {"notice_version": [NOTICE_VERSION], "application_route": []}
        )

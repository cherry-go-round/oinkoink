"""LLM 구조화 출력 모델(754 후속): GMS grammar 크기와 옛 처리 기록 재생."""

import anthropic
import pytest
from pydantic import TypeAdapter

from oinkoink_ai.extract import llm_models
from oinkoink_ai.extract.llm_models import LLMRentCondition

# GMS 출력 형식으로 쓰는 묶음 모델 전부
OUTPUT_MODELS = [
    getattr(llm_models, name)
    for name in dir(llm_models)
    if name.startswith("LLM") and name.endswith("Extraction")
]


@pytest.mark.parametrize("model", OUTPUT_MODELS, ids=lambda m: m.__name__)
def test_output_schema_has_no_optional_property(model) -> None:
    """선택 칸(기본값)이 있으면 GMS가 grammar를 거절한다(411, 754 뒤 HTTP 400). 모든 칸이 필수다."""
    schema = anthropic.transform_schema(TypeAdapter(model).json_schema())
    for name, definition in {"root": schema, **schema.get("$defs", {})}.items():
        properties = definition.get("properties")
        if properties:
            assert set(properties) == set(definition.get("required", [])), name


def test_data_output_schema_stays_within_field_budget() -> None:
    """데이터 묶음 형식은 이미 GMS grammar 한도 가까이다(411 일정 칸, 754 임대조건 칸에서 HTTP 400).

    754 전 칸 수(56)보다 늘리면 배포 전에 여기서 걸린다. 늘려야 하면 칸을 묶거나 호출을 나누고,
    GMS 진단 호출로 grammar가 통과하는지 확인한 뒤 이 숫자를 바꾼다.
    """
    schema = anthropic.transform_schema(TypeAdapter(llm_models.LLMDataExtraction).json_schema())
    definitions = [schema, *schema.get("$defs", {}).values()]

    assert sum(len(d.get("properties", {})) for d in definitions) <= 56


def test_old_rent_record_moves_max_conversion_to_increase_end() -> None:
    """754 전 처리 기록의 max_conversion_*를 증액 끝 칸으로 옮겨 재생한다."""
    old = {name: "" for name in LLMRentCondition.model_fields if not name.startswith("conversion_")}
    old |= {"max_conversion_deposit": "26,080,000", "max_conversion_rent": "64590"}
    old["evidence_clause_ids"] = []

    rent = LLMRentCondition.model_validate(old)

    assert (rent.conversion_increase_end, rent.conversion_decrease_end) == ("26,080,000/64590", "")

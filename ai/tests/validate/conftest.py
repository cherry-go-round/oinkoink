"""검증 테스트용 가짜 LLM과 LLM 출력 만들기."""

import json
from types import SimpleNamespace

import pytest

from oinkoink_ai.extract import build_bundles, extract_rules
from oinkoink_ai.extract.llm_models import LLMExtraction, LLMRule
from oinkoink_ai.validate import ClauseIndex, create_bundle_validator, validate_bundle_extraction

NV = "NV-TEST-1"
MODEL = "claude-sonnet-5-5"
PATH = ["■ 입주자격"]
BODY = "공고일 현재 무주택자로서 총자산 3억4,500만원 이하, 1986.10.03. 이후 출생한 사람. "


class FakeLLM:
    """messages.parse만 흉내 낸다. 출력 목록을 차례로 돌려주고 받은 입력을 남긴다."""

    def __init__(self, *outputs: LLMExtraction | None):
        self.outputs = list(outputs)
        self.contents: list[str] = []
        self.messages = self

    def parse(self, **kwargs):
        self.contents.append(kwargs["messages"][0]["content"])
        usage = SimpleNamespace(input_tokens=1000, output_tokens=500)
        return SimpleNamespace(
            parsed_output=self.outputs.pop(0),
            stop_reason="end_turn",
            usage=usage,
            _request_id="req_1",
        )


def _make_rule(**changes) -> LLMRule:
    values = {
        "key": "R1",
        "apply_track_label": "",
        "evidence_clause_ids": ["C-aaaaaaaa-0002"],
        "stage": "APPLY",
        "scope_unit_kind": "NONE",
        "scope_unit_value": "",
        "subject_label": "신청자",
        "topic_code": "HOUSING",
        "household_scope_key": "",
        "condition_json": json.dumps(
            {"cmp": "==", "left": {"user": "owns_house_self"}, "right": {"const": False}}
        ),
        "base_date_json": "",
        "effect_kind": "ELIGIBLE",
        "effect_value": "",
        "grade": "REQUIRED",
        "method": "ENGINE",
        "self_check_question": "",
        "certainty": "CONFIRMED",
        "conflict_group": "",
        "fact_source": "PUBLIC_RECORD",
        "source_label": "무주택",
    }
    return LLMRule(**(values | changes))


def _make_output(*rules: LLMRule, lookup_tables=(), unextracted=()) -> LLMExtraction:
    return LLMExtraction(
        rules=list(rules) or [_make_rule()],
        lookup_tables=list(lookup_tables),
        household_scopes=[],
        unextracted=list(unextracted),
    )


@pytest.fixture
def make_rule():
    return _make_rule


@pytest.fixture
def make_output():
    return _make_output


@pytest.fixture
def condition_case(make_clause, make_document):
    """본문 1개짜리 조건 묶음과 그 문서."""
    clauses = [
        make_clause("C-aaaaaaaa-0001", "■ 입주자격", PATH),
        make_clause("C-aaaaaaaa-0002", BODY + "가" * 300, PATH),
    ]
    document = make_document(clauses)
    return build_bundles(document)[0], [document]


@pytest.fixture
def run_validation():
    """가짜 LLM 출력으로 추출(검증 켬) → 최종 처리까지 돌린다. (보고, 가짜 LLM)."""

    def run(case, *outputs):
        bundle, documents = case
        llm = FakeLLM(*outputs)
        result = extract_rules(
            bundle,
            llm=llm,
            model=MODEL,
            notice_version_id=NV,
            validate=create_bundle_validator(documents),
        )
        report = validate_bundle_extraction(
            result, bundle, ClauseIndex(documents), notice_version_id=NV
        )
        return report, llm

    return run

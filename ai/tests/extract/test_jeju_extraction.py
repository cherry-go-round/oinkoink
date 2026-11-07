"""제주 청년매입 자격 절의 실제 GMS 출력으로 변환·재추출 경로를 다시 돈다(226 완료 기준 2).

출력: fixtures/llm_outputs/jeju-youth-purchase-B*.json (10/28 Sonnet 5.5 호출, 시도별 응답 그대로).
가짜 LLM이 기록된 응답을 차례로 돌려준다. 크레딧이 들지 않는다.
"""

import json
from pathlib import Path
from types import SimpleNamespace

import pytest

from oinkoink_ai.extract import extract_rules
from oinkoink_ai.extract.llm_models import LLMExtraction
from oinkoink_ai.schema.codes import EffectKind, ScopeUnitKind
from oinkoink_ai.schema.models import NoticeVersion
from oinkoink_ai.schema.result import ExtractionResult

OUTPUTS = Path(__file__).parents[1] / "fixtures" / "llm_outputs"
SAMPLE = Path(__file__).parents[1] / "fixtures" / "extraction_samples" / "jeju-youth-purchase.json"
# 조건 묶음 기록(226-v1, 재추출 포함). 데이터·선정방식 기록(230-v1)은 test_pipeline이 쓴다
BUNDLE_FILES = [OUTPUTS / f"jeju-youth-purchase-{b}.json" for b in ("B04", "B06", "B07")]
NV = "NV-M08-1"


class ReplayLLM:
    def __init__(self, attempts: list[dict]):
        self.attempts = list(attempts)
        self.calls = 0
        self.messages = self

    def parse(self, **kwargs):
        attempt = self.attempts[self.calls]
        self.calls += 1
        output = attempt["output"]
        return SimpleNamespace(
            parsed_output=LLMExtraction.model_validate(output) if output else None,
            stop_reason=attempt["stop_reason"],
            usage=SimpleNamespace(**attempt["usage"]),
            _request_id=attempt["request_id"],
        )


@pytest.fixture(scope="module")
def results(jeju_bundles_226, recorded_columns):
    by_id = {b.bundle_id: b for b in jeju_bundles_226}
    out = {}
    for path in BUNDLE_FILES:
        record = json.loads(path.read_text("utf-8"))
        bundle = by_id[record["bundle_id"]]
        assert bundle.section_path == record["section_path"]  # 묶기가 바뀌면 출력을 다시 받는다
        llm = ReplayLLM(record["attempts"])
        out[bundle.section_path[-1]] = (
            extract_rules(bundle, llm=llm, model=record["model"], notice_version_id=NV),
            llm.calls,
            len(record["attempts"]),
        )
    return out


def test_recorded_outputs_replay_with_same_attempts(results) -> None:
    assert BUNDLE_FILES, "실제 출력 fixture가 없다"
    for result, calls, recorded in results.values():
        assert calls == recorded  # 재추출 판단이 기록 때와 같다
        assert not result.is_output_missing


def test_all_objects_pass_schema_models(results) -> None:
    sample = json.loads(SAMPLE.read_text("utf-8"))
    extraction = ExtractionResult(
        notice_version=[NoticeVersion.model_validate(sample["notice_version"][0])],
        rule=[r for result, _, _ in results.values() for r in result.rules],
        lookup_table=[t for result, _, _ in results.values() for t in result.lookup_tables],
        household_scope=[h for result, _, _ in results.values() for h in result.household_scopes],
    )

    assert extraction.rule
    dumped = extraction.model_dump(mode="json")
    assert ExtractionResult.model_validate(dumped).rule == extraction.rule


def test_rank2_income_uses_parent_scope_with_qna_evidence(results) -> None:
    result = results["■ 입주순위"][0]
    scopes = {h.household_scope_id: h for h in result.household_scopes}
    rank2 = [
        r
        for r in result.rules
        if r.scope_unit
        and r.scope_unit.kind == ScopeUnitKind.RANK
        and r.scope_unit.value == 2
        and r.household_scope_id
    ]

    assert rank2, "2순위 규칙이 세대범위를 쓰지 않는다"
    for rule in rank2:
        scope = scopes[rule.household_scope_id]
        evidence = set(rule.evidence_clause_ids) | set(scope.evidence_clause_ids)
        assert evidence & {"C-52279bd5-0004", "C-52279bd5-0005", "C-52279bd5-0005-r001"}


def test_income_table_matches_notice_values(results) -> None:
    tables = [t for result, _, _ in results.values() for t in result.lookup_tables]
    cells = [t.cells for t in tables if t.table_kind == "INCOME_THRESHOLD"]

    # 222 샘플과 같은 기준값(2순위 100%: 1인 4,576,036 · 2인 6,452,897 · 3인 8,168,429)
    assert any(c.get("3") == 8168429 and c.get("1") == 4576036 for c in cells)


def test_points_rules_come_from_points_table(results) -> None:
    result = results["■ 동일 순위 내 경합 시 우선순위 결정방법"][0]
    points = [r for r in result.rules if r.effect.kind == EffectKind.ADD_POINTS]

    assert {r.effect.value for r in points} >= {1, 2, 3}
    assert all(any(e.startswith("C-b40127b8-0040") for e in r.evidence_clause_ids) for r in points)

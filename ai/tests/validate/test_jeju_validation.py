"""제주 청년매입 자격 절의 실제 GMS 출력(226 fixture)에 검증을 켜고 다시 돈다. 크레딧이 들지 않는다.

출력은 10/28 Sonnet 5.5 호출 그대로다. 검증을 켜도 재추출 판단이 기록 때와 같아서(B04·B06 1회,
B07 2회) 기록된 응답만으로 끝까지 돈다. 결과는 결과 문서 227 4절과 같다.

기간 방향 검사(-308)는 기록 뒤에 생겼다. 기록의 졸업 2년 규칙이 옛 표기(`<= 2`)라 그 검사를 켜면
기록에 없는 재추출을 부르므로, 재생에서는 빼고 따로 확인한다(`test_old_period_writing_is_caught`).
"""

import json
from pathlib import Path
from types import SimpleNamespace

import pytest

from oinkoink_ai.extract import extract_rules
from oinkoink_ai.extract.llm_models import LLMExtraction
from oinkoink_ai.schema.codes import FailureReason, JudgmentMethod, ValidationStatus
from oinkoink_ai.validate import ClauseIndex, create_bundle_validator, validate_bundle_extraction
from oinkoink_ai.validate.checks import validate_period_direction

OUTPUTS = Path(__file__).parents[1] / "fixtures" / "llm_outputs"
NV = "NV-M08-1"


class ReplayLLM:
    def __init__(self, attempts: list[dict]):
        self.attempts = list(attempts)
        self.calls = 0
        self.messages = self

    def parse(self, **kwargs):
        attempt = self.attempts[self.calls]  # 기록보다 많이 부르면 IndexError
        self.calls += 1
        output = attempt["output"]
        return SimpleNamespace(
            parsed_output=LLMExtraction.model_validate(output) if output else None,
            stop_reason=attempt["stop_reason"],
            usage=SimpleNamespace(**attempt["usage"]),
            _request_id=attempt["request_id"],
        )


@pytest.fixture(scope="module")
def reports(jeju_bundles_226, jeju_documents, recorded_columns):
    by_id = {b.bundle_id: b for b in jeju_bundles_226}
    validate_all = create_bundle_validator(jeju_documents)

    def validate(converted, bundle):
        period = validate_period_direction(converted)
        return [f for f in validate_all(converted, bundle) if f not in period]

    index = ClauseIndex(jeju_documents)
    out = {}
    for path in [OUTPUTS / f"jeju-youth-purchase-{b}.json" for b in ("B04", "B06", "B07")]:
        record = json.loads(path.read_text("utf-8"))
        bundle = by_id[record["bundle_id"]]
        llm = ReplayLLM(record["attempts"])
        result = extract_rules(
            bundle, llm=llm, model=record["model"], notice_version_id=NV, validate=validate
        )
        report = validate_bundle_extraction(result, bundle, index, notice_version_id=NV)
        out[bundle.bundle_id] = (report, llm.calls, len(record["attempts"]))
    return out


def test_retry_decisions_match_recorded_attempts(reports) -> None:
    assert set(reports) == {"B04", "B06", "B07"}
    for _report, calls, recorded in reports.values():
        assert calls == recorded


def test_no_false_alarm_on_amounts_dates_and_coverage(reports) -> None:
    """금액(만원 환산)·생년월일·소득표 칸 값은 원문과 맞고, 빠뜨린 조항도 없다."""
    for bundle_id in ("B04", "B06"):
        report = reports[bundle_id][0]
        assert report.failures == []
        assert all(
            r.validation_status == ValidationStatus.PASSED or r.method == JudgmentMethod.UNSUPPORTED
            for r in report.rules
        )
    for report, _, _ in reports.values():
        assert report.added_rule_ids == [] and report.dropped_rule_ids == []


def test_count_boundary_rewritten_by_llm_is_caught(reports) -> None:
    """B07: 원문 "12회 이상 24회 미만"을 between 상한 23으로 바꾼 규칙 2개(재추출 뒤에도 남음)."""
    report = reports["B07"][0]
    unresolved = [r for r in report.rules if r.validation_status == ValidationStatus.UNRESOLVED]

    assert report.is_retried
    assert len(unresolved) == 2
    assert all(r.failure_reasons == [FailureReason.NO_EVIDENCE] for r in unresolved)
    assert {r.natural_key.split("|")[-1] for r in unresolved} == {
        "POINTS_SUBSCRIPTION_12",
        "POINTS_SUBSCRIPTION_6",
    }
    assert sorted(f.detail for f in report.failures) == [
        "숫자 11 이(가) 근거 원문에 없음(단위 환산 포함)",
        "숫자 23 이(가) 근거 원문에 없음(단위 환산 포함)",
    ]


def test_old_period_writing_is_caught(reports) -> None:
    """기록의 졸업 2년 규칙(B04, `<= 2`)은 -308 기간 방향 검사에 걸린다(지금 지시는 `< 2`)."""
    rules = reports["B04"][0].rules
    caught = validate_period_direction(SimpleNamespace(rules=rules, keys={}))

    assert len(caught) == 1
    assert caught[0].reason == FailureReason.SCHEMA_INVALID

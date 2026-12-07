"""extract_rules: 가짜 LLM으로 재추출 횟수, 실패 이유 전달, 거절·외부 오류를 본다."""

import json
from types import SimpleNamespace

import anthropic
import httpx2
import pytest

from oinkoink_ai.core.config import Settings
from oinkoink_ai.core.errors import ExternalServiceError
from oinkoink_ai.extract import build_bundles, create_extract_client, extract_rules
from oinkoink_ai.extract.convert import ObjectFailure
from oinkoink_ai.extract.llm_models import LLMExtraction, LLMRule
from oinkoink_ai.extract.prompts import (
    PROMPT_VERSION,
    build_data_system_prompt,
    build_system_prompt,
)
from oinkoink_ai.schema.codes import FailureReason, ValidationStatus

NV = "NV-TEST-1"
MODEL = "claude-sonnet-5-5"


@pytest.fixture
def bundle(make_clause, make_document):
    path = ["■ 입주자격"]
    clauses = [
        make_clause("C-aaaaaaaa-0001", "■ 입주자격", path),
        make_clause("C-aaaaaaaa-0002", "공고일 현재 무주택자. " + "가" * 300, path),
    ]
    return build_bundles(make_document(clauses))[0]


def _output(*evidence: str) -> LLMExtraction:
    rule = LLMRule(
        key="R1",
        apply_track_label="",
        evidence_clause_ids=list(evidence or ["C-aaaaaaaa-0002"]),
        stage="APPLY",
        scope_unit_kind="NONE",
        scope_unit_value="",
        subject_label="신청자",
        topic_code="HOUSING",
        household_scope_key="",
        condition_json=json.dumps(
            {"cmp": "==", "left": {"user": "owns_house"}, "right": {"const": False}}
        ),
        base_date_json='{"notice": "notice_date"}',
        effect_kind="ELIGIBLE",
        effect_value="",
        grade="REQUIRED",
        method="ENGINE",
        self_check_question="",
        certainty="CONFIRMED",
        conflict_group="",
        fact_source="PUBLIC_RECORD",
        source_label="무주택",
    )
    return LLMExtraction(rules=[rule], lookup_tables=[], household_scopes=[], unextracted=[])


class FakeLLM:
    """messages.parse만 흉내 낸다. 응답 목록을 차례로 돌려주고 받은 입력을 남긴다."""

    def __init__(self, *replies):
        self.replies = list(replies)
        self.contents: list[str] = []
        self.messages = self

    def parse(self, **kwargs):
        self.contents.append(kwargs["messages"][0]["content"])
        assert kwargs["output_format"] is LLMExtraction
        assert kwargs["output_config"] == {"effort": "medium"}
        reply = self.replies.pop(0)
        if isinstance(reply, Exception):
            raise reply
        return reply


def _reply(output: LLMExtraction | None, stop_reason: str = "end_turn"):
    usage = SimpleNamespace(input_tokens=10000, output_tokens=5000)
    return SimpleNamespace(
        parsed_output=output, stop_reason=stop_reason, usage=usage, _request_id="req_1"
    )


def test_passes_on_first_attempt(bundle) -> None:
    llm = FakeLLM(_reply(_output()))
    result = extract_rules(bundle, llm=llm, model=MODEL, notice_version_id=NV)

    assert len(llm.contents) == 1 and llm.contents[0] == bundle.text
    assert [r.validation_status for r in result.rules] == [ValidationStatus.PASSED]
    assert result.calls[0].est_credits == 700  # 10k × 20 + 5k × 100 (1k당)
    assert result.calls[0].request_id == "req_1"


def test_retries_once_with_failure_reasons(bundle) -> None:
    llm = FakeLLM(_reply(_output("C-zzzzzzzz-0001")), _reply(_output()))
    result = extract_rules(bundle, llm=llm, model=MODEL, notice_version_id=NV)

    assert len(llm.contents) == 2
    assert "앞 추출의 검증 실패" in llm.contents[1]
    assert "R1 NO_EVIDENCE: 없는 근거 id ['C-zzzzzzzz-0001']" in llm.contents[1]
    assert [r.validation_status for r in result.rules] == [ValidationStatus.PASSED]
    assert not result.failures and [c.attempt for c in result.calls] == [1, 2]


def test_second_failure_is_kept_as_unresolved_without_third_call(bundle) -> None:
    def always_fail(converted, bundle):
        return [ObjectFailure("R1", FailureReason.NO_EVIDENCE, "숫자가 원문에 없음")]

    llm = FakeLLM(_reply(_output()), _reply(_output()))
    result = extract_rules(bundle, llm=llm, model=MODEL, notice_version_id=NV, validate=always_fail)

    assert len(llm.contents) == 2  # 1회만 다시 뽑는다
    assert "R1 NO_EVIDENCE: 숫자가 원문에 없음" in llm.contents[1]
    assert result.rules[0].validation_status == ValidationStatus.UNRESOLVED
    assert result.rules[0].failure_reasons == [FailureReason.NO_EVIDENCE]


@pytest.mark.parametrize("stop_reason", ["refusal", "max_tokens"])
def test_refusal_or_cut_output_is_retried_then_missing(bundle, stop_reason) -> None:
    llm = FakeLLM(_reply(None, stop_reason), _reply(None, stop_reason))
    result = extract_rules(bundle, llm=llm, model=MODEL, notice_version_id=NV)

    assert len(llm.contents) == 2
    assert result.is_output_missing and not result.rules
    assert result.failures[0].reason == FailureReason.SCHEMA_INVALID
    assert stop_reason in result.failures[0].detail


def test_first_output_is_kept_when_retry_has_no_output(bundle) -> None:
    llm = FakeLLM(_reply(_output("C-aaaaaaaa-0002", "C-zzzzzzzz-0001")), _reply(None, "refusal"))
    result = extract_rules(bundle, llm=llm, model=MODEL, notice_version_id=NV)

    assert not result.is_output_missing and len(result.calls) == 2
    assert result.rules[0].failure_reasons == [FailureReason.NO_EVIDENCE]


def _status_error(status: int) -> anthropic.APIStatusError:
    response = httpx2.Response(
        status, request=httpx2.Request("POST", "https://gms.test/v1/messages")
    )
    return anthropic.APIStatusError("요청 실패", response=response, body=None)


def _timeout() -> anthropic.APITimeoutError:
    return anthropic.APITimeoutError(request=httpx2.Request("POST", "https://gms.test"))


@pytest.mark.parametrize(
    ("status", "retryable", "calls"), [(429, True, 3), (529, True, 3), (400, False, 1)]
)
def test_api_status_error_becomes_external_service_error(bundle, status, retryable, calls) -> None:
    llm = FakeLLM(*[_status_error(status)] * 3)

    with pytest.raises(ExternalServiceError) as caught:
        extract_rules(bundle, llm=llm, model=MODEL, notice_version_id=NV, wait_multiplier=0)
    assert (caught.value.status_code, caught.value.retryable) == (status, retryable)
    # 429·5xx는 max_attempts(3)번까지 다시 보내고, 400은 바로 올린다
    assert len(llm.contents) == calls


def test_temporary_error_then_success(bundle) -> None:
    llm = FakeLLM(_status_error(503), _reply(_output()))
    result = extract_rules(bundle, llm=llm, model=MODEL, notice_version_id=NV, wait_multiplier=0)

    assert len(llm.contents) == 2 and len(result.rules) == 1
    assert len(result.calls) == 1  # 호출 기록은 묶음 시도 1번(1차 추출)


def test_timeout_is_not_resent(bundle) -> None:
    """타임아웃은 GMS가 처리 중일 수 있어 같은 요청을 다시 보내지 않는다(중복 과금 방지)."""
    llm = FakeLLM(_timeout(), _reply(_output()))

    with pytest.raises(ExternalServiceError) as caught:
        extract_rules(bundle, llm=llm, model=MODEL, notice_version_id=NV, wait_multiplier=0)
    assert caught.value.retryable and caught.value.status_code is None
    assert len(llm.contents) == 1


def test_first_result_is_kept_when_retry_call_fails(bundle) -> None:
    """재추출 호출이 오류로 끝나도 이미 과금된 1차 결과를 버리지 않는다."""
    llm = FakeLLM(_reply(_output("C-aaaaaaaa-0002", "C-zzzzzzzz-0001")), _timeout())
    result = extract_rules(bundle, llm=llm, model=MODEL, notice_version_id=NV, wait_multiplier=0)

    assert len(result.rules) == 1 and len(result.calls) == 1
    assert result.rules[0].failure_reasons == [FailureReason.NO_EVIDENCE]
    assert result.retry_error is not None and "APITimeoutError" in result.retry_error


def test_extract_client_turns_off_sdk_retries() -> None:
    settings = Settings(
        gms_api_key="test-key-123456",
        gms_base_url="https://gateway.example.com/gmsapi",
        gms_max_retries=2,
    )
    client = create_extract_client(settings)

    assert client.max_retries == 0
    assert (
        str(client.base_url).rstrip("/") == "https://gateway.example.com/gmsapi/api.anthropic.com"
    )


def test_condition_prompt_sets_unsupported_and_alternatives() -> None:
    """-415: 칼럼 밖 조건은 미등록, 대안·예외는 규칙 하나, 확정도 기준(추출이 판정과 맞물린다)."""
    system = build_system_prompt()

    assert "SELF_CHECK" not in system
    assert '{"any": [혼인 중, 예비신혼, 한부모]}' in system
    assert "표현되는 대안만 조건으로 통과시키지 말고" in system
    assert "질문을 만들지 않고 컬럼도 새로 만들지 않습니다" in system
    assert "컬럼이 있는 사실" in system
    assert "시·도 이름을 시·군·구 칸의 목록에 넣지 않습니다" in system
    assert "세대범위를 쓴다는 이유만으로 NEEDS_REVIEW" in system
    assert "OTHER_ENGAGED" in system


def test_condition_prompt_keeps_relations_and_periods() -> None:
    """304-v3: 관계는 하나씩, N년 이내는 < N. 같은 등본은 구성원 조건이다(-414)."""
    system = build_system_prompt()

    assert '{"member": "is_resident_together"} == true' in system
    assert "따로 사는 가족은 세대구성원이 아닙니다" in system
    assert "그 정의를 쓰는 모든 세대범위" in system
    assert "SELF 에는 구성원 조건을 넣지 않습니다" in system
    assert "「세대 분리된 배우자 포함」이면 넣지 않습니다" in system
    assert "STEP_PARENT" not in system
    assert "HOUSEHOLD_MEMBER 는 공고 정의의 관계로 적을 수 없는" in system
    assert '"N년 이내"·"N개월 이내"·"N일 이내"는 cmp "<" N' in system
    assert "연·월과 일수를 함께 적으면 연·월로" in system
    assert "일수를 days 로" not in system


def test_condition_prompt_sets_needs_review_by_passing() -> None:
    """359: 엔진은 효과를 반영한 뒤의 통과에 확정도를 건다(D12). 금지 규칙은 거짓일 때가 통과다."""
    system = build_system_prompt()

    assert "규칙이 통과로 나와도 실제로는 통과가 아닐 수 있을 때만" in system
    assert "참이어도 실제로는 거짓일 수 있을 때" in system
    assert "거짓이어도 실제로는 참일 수 있을 때" in system
    assert "세대원 중 주택 소유자는 신청 불가" in system
    assert "요건에서 컬럼이 있는 사실의 범위가 원문보다 좁을 뿐이면" in system
    assert "(예: 장애인에 배우자 포함, 출산자녀 수에 따른 소득 기준 가산)" in system
    assert "참·거짓을 실제로 바꿀 수 있을 때만" not in system


def test_condition_prompt_skips_rules_from_general_sentence() -> None:
    """359: 뒤의 요건을 가리키는 총칙 문장으로 규칙을 만들지 않는다(전북 B03 가짜 소득 규칙)."""
    assert "뒤의 요건을 가리키기만 하는 총칙 문장" in build_system_prompt()


def test_condition_prompt_picks_benefit_column_and_minor_exception() -> None:
    """363·415: 수급 칸은 원문 범위에 맞게, 맞는 칸이 없으면 미등록, 미성년 예외는 조건식으로."""
    system = build_system_prompt()

    assert "생계·의료·주거급여는 is_basic_livelihood_recipient" in system
    assert "주거급여만·교육급여는 recipient_benefit_types" in system
    assert "원문이 교육급여를 함께 나열하면" in system
    assert '{"contains": {"user": "recipient_benefit_types"}' in system
    assert "부모 외 세대원의 수급처럼 맞는 칸이 없으면" in system
    assert "미성년 예외만은 미등록으로 두지 않습니다" in system
    # 645-v1: 형제자매 부양도 minor_head_exception_type으로 쓴다(unextracted로 넘기지 않음)
    assert "형제자매 부양 등 표현 못 한 예외는 unextracted" not in system
    assert "is_housing_benefit" not in system and "is_education_benefit" not in system


def test_condition_prompt_settles_certainty_of_future_duty() -> None:
    """337: 미래 이행 의무는 확정도 사유가 아님."""
    system = build_system_prompt()

    assert "공고일 뒤에 이행할 의무" in system
    assert "행마다 값이 하나면 그 값이 기준" in system
    assert 'topic_code="OTHER_ADULT"' in system
    assert '{"cmp": ">=", "left": {"date_diff": {"from": {"user": "birth_date"}' in system


def test_condition_prompt_counts_newborn_children_for_surcharge() -> None:
    """401: 출생자녀 가산은 출생자녀 세대범위와 agg count를 축으로 한 값참조표로 쓴다."""
    system = build_system_prompt()

    assert '{"agg": "count", "member": "birth_date", "scope": 세대범위 키}' in system
    assert "출생자녀 세대범위를 따로 둡니다" in system
    assert "출생자녀 수 축 값은 0부터 5까지" in system
    assert '원문이 "7년(2,555일)"처럼 연·월과 일수를 함께 적으면 연·월로 씁니다' in system


def test_condition_prompt_skips_repeated_ranks_and_trusts_spouse_household() -> None:
    """401-v2: 선정 순서가 되풀이한 순위는 규칙으로 만들지 않는다. 분리 배우자 세대원까지 넣는
    세대구성원 정의는 엔진이 다루므로 그 까닭만으로 확인 필요로 두지 않는다."""
    system = build_system_prompt()

    assert "순위 유형 이름만 다시 나열하면" in system
    assert "무주택 규칙을 다시 만들지 않습니다" in system
    assert "이 까닭만으로 NEEDS_REVIEW 로 두지 않습니다" in system


def test_condition_prompt_combines_parent_recipient_with_residence_and_age() -> None:
    """401-v3: 부모 수급 + 같은 등본 또는 30세 미만은 미등록으로 두지 않고 칸을 조합한다."""
    system = build_system_prompt()

    assert "부모 수급에 같이 사는지·나이 조건이 붙으면" in system
    assert '{"contains": {"user": "parents_recipient_status"}, "any_of": ["RECIPIENT"]}' in system


def test_condition_prompt_gates_job_seeker_branch() -> None:
    """494-v1: 졸업·최종 학교 유형 갈래에 is_job_seeker == true(정선 B10-02)."""
    system = build_system_prompt()

    assert (
        "취업준비생 요건(졸업·중퇴 후 기간, 최종 학교 유형)을 쓰는 갈래에는 is_job_seeker == true"
        in system
    )


def test_condition_prompt_keeps_defined_branches_and_spouse_subscription() -> None:
    """542-v1: 정의 문장의 덧붙은 말, 신청 지역 단서, 본인 또는 배우자 청약저축."""
    system = build_system_prompt()

    assert '"직장에 재직 중이지 않은 취업준비생"은 is_job_seeker == true 하나로' in system
    assert "신청할 수 있는 지역을 정한 단서" in system
    assert "통과 조건(ELIGIBLE)으로 두지 않습니다" in system
    assert (
        '{"any": [has_subscription_account == true, spouse_has_subscription_account == true]}'
        in system
    )


def test_condition_prompt_handles_rank_source_rest_rank_and_spouse() -> None:
    """501-v1: 참조 순위 표 금지, 「앞 순위에 해당하지 않는 자」, 예비배우자·배우자 시·도(정선)."""
    system = build_system_prompt()

    assert "참조로 붙은 순위 표로는 만들지 않습니다" in system
    assert "이 예외는 순위 부여 규칙에만 해당합니다" in system  # 공주 배점이 빠졌다
    assert '{"not": {"any": [앞 순위 조건들]}}' in system
    assert "예비신혼부부의 예비배우자도 배우자 칸으로" in system
    assert "spouse_residence_sido" in system


def test_condition_prompt_keeps_unjudgeable_points_as_unsupported_rules() -> None:
    """501-v1: 칸이 없는 배점·요건도 미추출이 아니라 UNSUPPORTED 규칙(512 표본 공주·김제)."""
    system = build_system_prompt()

    assert "unextracted 에만 적지 않고 이 UNSUPPORTED 규칙으로 남깁니다" in system
    assert "배우자 세대분리는 중복입주로서 입주 불가" in system
    assert '중복 신청 시 전부 무효"와 다른 공고와의 중복 제한은 규칙이 아닙니다' in system


def test_condition_prompt_splits_newlywed_type_and_youth_alternatives() -> None:
    """495-v1: 신혼부부·한부모 유형 규칙과 요건 규칙 나누기, 자녀 나이 quantify, 사회초년생 대안."""
    system = build_system_prompt()

    assert "신혼부부·한부모가족 계층의 자격은 규칙 두 개로 나눕니다" in system
    assert 'topic_code="OTHER_NEWLYWED_PERIOD"' in system
    assert '"N세 이하 자녀"는 컬럼이 없는 사실이 아닙니다' in system
    assert '{"member": "is_fetus"} == true' in system
    assert "income_work_period <= 60(months)" in system
    assert "income_work_period" in system  # 필요할 때 받는 정보로 옮겨 컬럼 목록에 들어간다


def test_condition_prompt_keeps_priority_supply_order_out_of_eligibility() -> None:
    """409-v1: 접수 안내 절의 선순위 대상은 규칙이 아니고, 선순위·후순위는 자격이 아니다(308340)."""
    system = build_system_prompt()

    assert "선순위·후순위 접수 대상을 다시 적은 것도 같습니다" in system
    assert "청약 24회 이상 등)을 ELIGIBLE 규칙으로 만들지 않습니다" in system
    assert '"공급 순서 — 선순위: …"' in system


def test_condition_prompt_turns_prohibitions_into_disqualification_rules() -> None:
    """409-v1: 외국인·배우자 자격검증 불가는 미추출이 아니라 결격 컬럼 규칙(338 ⑨)."""
    system = build_system_prompt()

    assert "금지 문장을 unextracted 에만 두지 않고 결격 컬럼 규칙으로 만듭니다" in system
    assert 'nationality_status == "FOREIGNER", CANNOT_APPLY' in system
    assert "spouse_is_unregistered_foreigner_or_overseas_korean == true, CANNOT_APPLY" in system


def test_condition_prompt_writes_birth_age_and_child_count() -> None:
    """524-v1: 출생일 나이는 date_diff, 미성년 자녀 수는 agg count(김제 B01·든든 B04)."""
    system = build_system_prompt()

    assert "생년월일을 날짜와 한쪽으로 비교하지 않습니다" in system
    assert '"1966.09.07. 이전 출생자(만 60세 이상)"' in system
    assert '"N세 미만 자녀 M명 이상"(다자녀 등)도 컬럼이 없는 사실이 아닙니다' in system
    assert "세대원 갈래를 빼면 같은 등본 부모 소득까지 더해져" in system  # 정선 B10, LHH-13
    assert "세대원 갈래는 본인 기준이라 기준표의 가구원수 키도" in system


def test_condition_prompt_keeps_residence_and_skips_status_income_gate() -> None:
    """622-v1: 총칙의 거주 요건은 규칙, 신분별 소득·자산 표는 신청 단계 규칙 없음(영구임대)."""
    system = build_system_prompt()

    assert "총칙 문장에 지역 이름까지 적힌 거주 요건은" in system
    assert "residence_sigungu in [시·도를 붙인 다섯 구 이름]" in system
    assert "소득·자산 기준이 신분·순위마다 다르게 정해져 있으면" in system
    assert "신청 단계(APPLY) 소득·자산·자동차 규칙을 만들지 않습니다" in system


def test_condition_prompt_adds_minor_children_axis_to_newborn_surcharge() -> None:
    """488-v1: 출생자녀 가산이 기준일 전 미성년 자녀 수로도 갈리면 축을 하나 더(SH·정선)."""
    system = build_system_prompt()

    assert "기준일 전 미성년 자녀 세대범위를 하나 더 둡니다" in system
    assert "기준일 이후 1명 + 기준일 전 1명 이상 → 20%p" in system
    assert "기존 미성년 자녀 합산처럼 표현하지 못한 조건" not in system


def test_selection_and_lease_prompts_for_no_limit_and_lease_terms() -> None:
    """497-v1: 예비자 유지기간 영구는 no_limit, 공고 단위 임대기간 지시(SH 행복)."""
    from oinkoink_ai.extract.prompts import build_lease_system_prompt, build_selection_system_prompt

    assert '{"waitlist_validity": {"no_limit": true}}' in build_selection_system_prompt()
    lease = build_lease_system_prompt()
    assert "최대 거주기간이 공급 대상(계층)마다 다르면 max_years 는" in lease


def test_condition_prompt_keeps_unsupported_shape_with_placeholder() -> None:
    """639-v1: 미등록 규칙도 원문 모양 그대로, 칸 없는 요건 자리에 NO_COLUMN(영구임대 사목·아목)."""
    system = build_system_prompt()

    assert '"NO_COLUMN|<원문 요건 짧게>"' in system
    assert "표현되는 요건만 남기고 빠진 요건을 지우지 않습니다" in system
    assert "NO_COLUMN|수급자 선정기준 소득인정액 이하" in system
    assert "빠진 대안 자리에 아래 NO_COLUMN 자리표시를 둡니다" in system
    assert "condition_json 에는 표현되는 대안을 쓰고, 빠진 대안은 unextracted 에" not in system


def test_condition_prompt_writes_minor_head_exception_types() -> None:
    """645-v1: 미성년 예외는 세대주 + minor_head_exception_type(원문에 있는 유형만)."""
    system = build_system_prompt()

    assert '{"in": {"user": "minor_head_exception_type"}, "set": [원문에 있는 유형]}' in system
    assert '형제자매를 부양하는 미성년 세대주 → "SUPPORTS_SIBLINGS"' in system
    assert "[is_household_head == true, has_children == true]" not in system


def test_condition_prompt_combines_household_and_newborn_income_surcharge() -> None:
    """646-v1: 가구원수 가산과 출산자녀 가산을 더한 비율 열로 소득 기준표 칸을 계산(LH 국민임대)."""
    system = build_system_prompt()

    assert "두 가산을 더한 비율의 열을 씁니다" in system
    assert "가구원 수 축 × 출산자녀 수 축 × 기준일 전 미성년 자녀 수 축" in system
    assert "「비율 구분」을 칸 없는 요건(NO_COLUMN)으로 두지 않습니다" in system


def test_condition_prompt_uses_date_range_of_period() -> None:
    """643-v1: 기간 요건을 원문이 날짜 범위로도 적으면 그 첫날로(SH 강북 혼인 7년, 618 SDP-13)."""
    system = build_system_prompt()

    assert "원문이 그 기간을 날짜 범위로도 적으면" in system
    assert '"right": {"const": "2019-10-26"}' in system
    assert '"N년 이내"·"N개월 이내"·"N일 이내"는 cmp "<" N' in system


def test_condition_prompt_writes_percent_table_when_amounts_missing() -> None:
    """648-v1: 공고에 금액이 없으면 비율 표(EXTERNAL·percent), 금액은 코드가 채움(김제)."""
    system = build_system_prompt()

    assert 'origin="EXTERNAL", unit="percent"' in system
    assert "금액을 짐작해 넣거나 NO_COLUMN·미등록으로 두지 않습니다" in system


def test_doc_prompt_uses_rank_codes_from_input() -> None:
    """652-v1: 서류 호출은 입력 끝 순위 항목의 코드로 순위 자격 증빙을 잇는다(영구임대)."""
    from oinkoink_ai.extract.prompts import build_doc_system_prompt

    system = build_doc_system_prompt()

    assert '"이 공고의 순위 항목" 목록의 순위 자격을 증빙하면 그 코드를 씁니다' in system


def test_condition_prompt_splits_ranks_by_house_type() -> None:
    """667-v1: 주택형마다 순위 기준이 다르면 주택형 조건을 붙이고, 청약통장이 있을 때만 묻는
    칸은 통장 있음과 함께 묶는다(GH 국민임대 안성공도)."""
    system = build_system_prompt()

    assert '{"in": {"unit_attr": "house_type"}, "set": ["39형", "49형"]}' in system
    assert "한 주택형 묶음의 기준을 빼고 다른 묶음만 내지 않습니다" in system
    assert '"right": {"const": true}}, 그 조건]} 처럼 통장 있음을 함께 묶습니다' in system
    assert '{"unit_attr": "house_type"}  (주택형마다 기준이 다를 때 그 주택형)' in system


def test_condition_prompt_compares_unit_district() -> None:
    """690-v1: 「해당 자치구」는 모집단위 자치구(`unit_attr: "gu"`)와 비교하고, 상수나 미등록으로
    두지 않는다(SH 행복 우선공급)."""
    system = build_system_prompt()

    assert (
        '{"cmp": "==", "left": {"user": "residence_sigungu"}, "right": {"unit_attr": "gu"}}'
        in system
    )
    assert 'residence_sigungu != {"unit_attr": "gu"} 를 all 로 묶습니다' in system
    assert "이 꼴을 미등록(UNSUPPORTED)으로 두지 않습니다" in system


def test_data_prompt_keeps_month_only_schedules() -> None:
    """613-v1: 달까지만 있는 일정은 TBD + source_text(SH 311962·311965 입주·계약)."""
    from oinkoink_ai.extract.prompts import build_data_system_prompt

    system = build_data_system_prompt()

    assert '날짜가 달까지만 있으면(예: "2027. 2월 ~ 3월 예정"' in system
    assert "없는 날(日)을 1일·말일로 채우지 않습니다" in system
    assert "일정마다 같은 원문으로 한 줄씩 냅니다" in system


def test_data_prompt_pairs_last_date_in_flow_chart() -> None:
    """487-v1: 흐름도 그림에서 남은 날짜·단계가 하나씩이면 짝짓는다(공주 예비자 발표 26.12.30)."""
    from oinkoink_ai.extract.prompts import build_data_system_prompt

    system = build_data_system_prompt()

    assert "위치로 짐작해 날짜를 붙이지 않습니다" in system
    assert "남은 날짜와 남은 단계가 하나씩뿐이면 그 둘은 짝짓습니다" in system
    assert "INDIVIDUAL_NOTICE 는 날짜가 없을 때만입니다" in system
    assert "서류를 낼 사람(서류제출 대상자)을 알리는 일정만 DOC_TARGET_ANNOUNCE" in system


def test_estimate_credits_with_cache_and_batch() -> None:
    """1크레딧 = $0.0001. Haiku 1천 토큰당 1.0·5.0, 캐시 쓰기 2배·읽기 0.1배, 배치 0.5배(515)."""
    from oinkoink_ai.extract.rules import estimate_credits

    assert estimate_credits("claude-haiku-5-5", 10_000, 1_000) == 15
    assert estimate_credits("claude-sonnet-5-5", 1_000, 100) == 30
    assert estimate_credits("claude-sonnet-5-5", 100, 100, cache_write_tokens=18_000) == 732
    assert estimate_credits("claude-sonnet-5-5", 100, 100, cache_read_tokens=18_000) == 48
    assert estimate_credits("claude-sonnet-5-5", 1_000, 100, batch=True) == 15


def test_credit_rates_match_price_table() -> None:
    """단가표가 Claude API 가격표(1M 토큰당 달러, 2026-11-03 확인)와 맞는다(528)."""
    from oinkoink_ai.extract.rules import estimate_credits

    usd_per_mtok = {
        "claude-sonnet-5-5": (2.00, 10.00),
        "claude-opus-5-5": (4.00, 20.00),
        "claude-haiku-5-5": (0.10, 0.50),
    }
    for model, (usd_input, usd_output) in usd_per_mtok.items():
        # 1크레딧 = $0.0001
        assert estimate_credits(model, 1_000_000, 0) == round(usd_input / 0.0001)
        assert estimate_credits(model, 0, 1_000_000) == round(usd_output / 0.0001)


def test_data_prompt_splits_conversion_endpoints() -> None:
    """754-v2: 「최대 전환 시」 끝점을 증액·감액 "보증금/월임대료" 두 칸으로 나눈다.

    증감액이 아니라 전환한 뒤의 금액을 쓴다.
    """
    from oinkoink_ai.extract.prompts import build_data_system_prompt

    system = build_data_system_prompt()

    assert 'conversion_decrease_end "4080000/139170"' in system
    assert "증감액(+5,000,000, -17,000,000)이 아니라 전환한 뒤의 금액을 씁니다" in system


def test_prompts_carry_860_examples() -> None:
    """860-v1: 우선배정은 선정방식 PRIORITY, 기계약자 신청 불가는 결격 칸 규칙이다."""
    from oinkoink_ai.extract.prompts import build_selection_system_prompt

    selection = build_selection_system_prompt()

    assert '"priority_ratio": 30' in selection and "잔여물량에서 재경쟁" in selection
    assert "기계약자 및 그 세대원" in build_system_prompt()
    assert "is_currently_public_rental_tenant == true, CANNOT_APPLY" in build_system_prompt()


def test_prompt_keeps_adult_rule_off_exempt_tiers() -> None:
    """872-v1: 성년 요건에서 뺀 계층(대학생·청년 등) 경로에는 성년 규칙을 만들지 않는다."""
    assert (
        "그 계층 경로에는 성년 규칙을 만들지 않고 나머지 경로에만 둡니다" in build_system_prompt()
    )


def test_prompt_keeps_whole_household_income_and_homeless_relax() -> None:
    """874-v1: 세대 전원 합산이면 세대원 갈래를 빼고, 무주택 완화는 자리표시 대안으로."""
    prompt = build_system_prompt()

    assert "세대원 본인 기준을 따로 적지 않으면 갈래를 만들지 않고" in prompt
    assert "엄격한 무주택 규칙을 따로 두지 않습니다" in prompt


def test_prompt_reads_resident_registration_as_active() -> None:
    """876-v1: 주민등록 칸 뜻은 「주민등록 유지」라 말소·거주불명 금지는 == false 로 쓴다."""
    prompt = build_system_prompt()

    assert "주민등록 유지(예·아니오). 말소·거주불명이 아니면 예" in prompt
    assert "주민등록 말소·거주불명 여부" not in prompt


def test_data_prompt_keeps_built_counts_out_of_units() -> None:
    """878-v1: 건설호수·공가 호수는 units 가 아니고, 예비입주자만 모집하면 units 도 예비자 수다."""
    prompt = build_data_system_prompt()

    assert PROMPT_VERSION == "878-v1"
    assert "건설호수·세대수·현재 공가 호수 칸은 units 가 아닙니다" in prompt
    assert "예비입주자만 모집하면 units·waitlist_units 모두 모집 예비자 수입니다" in prompt
    assert "단지 구성 문장" in prompt

"""LLM 구조화 출력(`messages.parse`의 output_format)용 모델.

받은 뒤 `convert.py`가 스키마 모델로 바꾼다.

스키마 모델(`oinkoink_ai.schema`)을 그대로 넘기지 않는 이유(PoC 154 `poc_schema.py`):
- 조건식은 재귀 트리라 구조화 출력 스키마로 쓰기 어렵다. JSON **문자열**로 받고 변환 때 검사한다.
- 선택 칸(Optional)이 많으면 "compiled grammar is too large"로 거절된다.
  값이 없으면 빈 문자열("")이다.
- id는 묶음 안 임시 키(R1·LT1·HS1)다. 공고 단위 id는 변환 때 붙인다.
- 코드값 칸도 enum이 아니라 문자열로 받는다. enum까지 넣으면 GMS가 같은 오류(400)로 거절했다(10/28).
  허용 값은 지시문에 `CODE_FIELDS`로 넣고, 스키마 모델이 변환 때 검사한다(틀리면 SCHEMA_INVALID).
- 출력은 여덟 가지다. 물색형 금액 기준은 공고당 1회 `LLMJeonseExtraction`이다(395).
  조건 묶음은 `LLMExtraction`(규칙·세대범위·값참조표), 데이터 묶음은
  `LLMDataExtraction`(모집단위·공급 배정·임대조건·일정, 230), 선정방식은 공고당 1회
  `LLMSelectionExtraction`(230), 서류 절은 `LLMDocExtraction`, 전환 기준·중복 제한·공고 행동은
  공고당 1회씩 `LLMConversionExtraction`·`LLMDuplicateExtraction`·`LLMNoticeActionExtraction`
  (286)이다.
"""

from enum import StrEnum
from typing import Any

from pydantic import BaseModel, ConfigDict, model_validator

from oinkoink_ai.extract.columns import MEMBER_RELATIONS
from oinkoink_ai.schema.codes import (
    AcquireType,
    Certainty,
    ConversionDirection,
    ConversionLimitKind,
    ConversionTargetKind,
    DateStatus,
    DocStage,
    EffectKind,
    FactSource,
    Grade,
    HouseholdItem,
    IssueAnchor,
    IssueWindowKind,
    JudgmentMethod,
    LookupTableKind,
    LookupTableOrigin,
    MemberRelation,
    NoticeActionKind,
    PeriodUnit,
    RankMode,
    RecruitUnitKind,
    RentAttachKind,
    RentStructure,
    RequirementGroup,
    RestrictionCode,
    RestrictionCompareBasis,
    RestrictionReleaseEvent,
    RuleStage,
    ScheduleEvent,
    SelectionStep,
    ValueStatus,
)

# 선정 단계 코드(임시 목록, 230). 확정은 FE·BE와 논의 뒤(4.2). 목록에 없으면 OTHER
SELECTION_STEPS = tuple(step.value for step in SelectionStep)


class _Strict(BaseModel):
    model_config = ConfigDict(extra="forbid")


class LLMRule(_Strict):
    key: str  # 묶음 안 임시 키. 예: R1
    apply_track_label: str  # 신청 경로 원문 표기. 공고 공통이면 ""
    evidence_clause_ids: list[str]
    stage: str
    scope_unit_kind: str  # RANK · TIER · OTHER · NONE
    scope_unit_value: str  # 예: "2"(2순위). NONE이면 ""
    subject_label: str  # 원문 대상. 예: "2순위 신청자"
    topic_code: str  # 조건이 보는 사실. 대문자 짧은 코드. 예: HOUSING, AGE, INCOME, POINTS_DISABLED
    household_scope_key: str  # 쓰는 세대범위 키. 없으면 ""
    condition_json: str  # 조건식 JSON 문자열. 미등록이고 표현할 부분이 없으면 ""
    base_date_json: str  # 기준일 피연산자 JSON 문자열
    effect_kind: str
    effect_value: str  # 순위 "2", 가점 "3". 없으면 ""
    grade: str
    method: str
    self_check_question: str  # 쓰지 않는다(-415). 항상 "". 옛 처리 기록을 재생하려고 칸은 둔다
    certainty: str
    conflict_group: str  # 같은 대상에 다른 기준이면 같은 이름. 없으면 ""
    fact_source: str
    source_label: str  # 원문 조건 요약


class LLMSelectionMethod(_Strict):
    """신청 경로 1개의 선정방식. 묶음마다 아는 만큼 내고 P6b가 경로마다 합친다.

    조건 출력·데이터 출력은 GMS grammar 크기 제한(400 "compiled grammar is too large")에 이미 닿아
    있어 칸을 하나도 더할 수 없었다(10/30 실측). 그래서 선정방식은 공고당 1회 따로 부르는 작은 출력
    (`LLMSelectionExtraction`)이다. 단계 밖의 칸은 JSON 문자열 하나(`detail_json`)로 받는다.
    """

    apply_track_label: str  # 경로 키. 모든 경로에 같으면 ""
    steps: list[str]  # SELECTION_STEPS 순서대로. 이 묶음이 말하지 않으면 []
    detail_json: str  # 아래 칸 중 원문에 있는 것만 담은 JSON 객체 문자열. 없으면 "{}"
    evidence_clause_ids: list[str]


# detail_json 칸(지시문에 넣는다)
SELECTION_DETAIL_FIELDS = {
    "tie_breaker": "동점·경합 처리 원문 요약(문자열)",
    "priority_ratio": "우선공급 비율 %(숫자)",
    "rank_mode": "FACT · APPLICANT_CHOICE",
    "rank_changeable": "신청 뒤 순위를 바꿀 수 있는지(참·거짓)",
    "points_max": "배점 만점(숫자)",
    "shortfall_transfer": "미달 물량 전환 원문(문자열)",
    "rejected_transfer": "탈락 시 다른 경로로 함께 신청되는지 원문(문자열)",
    "waitlist_validity": (
        "예비자 유지기간 {value, unit, start_event}. 별도 기간 없음·영구면 {no_limit: true}"
    ),
}


class LLMLookupAxis(_Strict):
    name: str  # 예: household_size
    values: list[str]


class LLMLookupCell(_Strict):
    key: list[str]  # 축 순서대로의 값. 예: ["3"]
    value: float


class LLMLookupTable(_Strict):
    key: str  # 예: LT1
    table_kind: str
    variant_code: str  # 같은 종류 표를 가르는 짧은 코드. 예: 100PCT, 50PCT
    apply_track_label: str
    source_clause_id: str  # 원본 표 조항 id
    axes: list[LLMLookupAxis]
    cells: list[LLMLookupCell]
    unit: str  # KRW · KRW/month · percent · points · other
    origin: str
    source_label: str
    evidence_clause_ids: list[str]


class LLMHouseholdMember(_Strict):
    relation: str
    condition_json: str  # 그 구성원을 넣는 조건(세대원 한 사람 기준). 없으면 ""


class LLMHouseholdScope(_Strict):
    key: str  # 예: HS1
    apply_track_label: str
    item: str
    applies_when_json: str  # 이 범위를 쓰는 경우의 조건식. 늘 쓰면 ""
    members: list[LLMHouseholdMember]
    exceptions: list[str]  # 제외 조건 원문
    source_label: str
    evidence_clause_ids: list[str]


class LLMExtraction(_Strict):
    rules: list[LLMRule]
    lookup_tables: list[LLMLookupTable]
    household_scopes: list[LLMHouseholdScope]
    unextracted: list[str]  # "[조항 id] 원문 요약 — 이유"


class LLMRecruitUnit(_Strict):
    key: str  # 예: RU1
    name: str  # 원문 단지명·주택군·지역
    unit_kind: str
    sido: str
    sigungu: str
    evidence_clause_ids: list[str]


class LLMSupplyAllocation(_Strict):
    key: str  # 예: SA1
    recruit_unit_key: str  # 이 출력의 recruit_units 키. 공고 전체면 ""
    house_type: str  # 주택형 원문(예: "29S"). 나누지 않으면 ""
    apply_track_label: str  # 경로 키. 모든 경로가 나눠 쓰면 ""
    units: str  # 공급 호수
    waitlist_units: str  # 예비 호수. 없으면 ""
    evidence_clause_ids: list[str]


class LLMRentCondition(_Strict):
    key: str  # 예: RC1
    attach_kind: str
    recruit_unit_key: str
    house_type: str
    apply_track_label: str
    applies_if_key: str  # 늘 적용이면 "ALL". 예: "RANK=1", "RANK=2,3", "INCOME=PRESENT"
    rent_structure: str
    deposit: str  # 원 단위 정수
    monthly_rent: str
    down_payment: str  # 계약금
    balance: str  # 잔금
    # 「최대 전환 시」 끝점(754). "보증금/월임대료" 한 칸씩. 예: "26080000/64590". 없으면 ""
    # 칸을 넷으로 나누면 GMS가 "compiled grammar is too large"로 거절한다(11/13 HTTP 400 실측).
    # 이 형식 전체 칸 수를 754 전(56)보다 늘리지 않는다(test_llm_models)
    conversion_increase_end: str  # 보증금을 가장 많이 올린(증액) 끝
    conversion_decrease_end: str  # 보증금을 가장 많이 내린(감액) 끝
    market_rate_min: str  # 시세 대비 비율 소수. 예: "0.4"
    market_rate_max: str
    market_rate_text: str  # 시세 비율 원문
    lease_initial_years: str
    lease_renewals: str
    lease_max_years: str
    lease_note: str
    value_status: str
    amount_basis_note: str  # 금액 근거·예외 원문 요약
    evidence_clause_ids: list[str]

    @model_validator(mode="before")
    @classmethod
    def fill_old_record(cls, data: Any) -> Any:
        """754 전 처리 기록의 `max_conversion_deposit`·`max_conversion_rent`를 증액 끝 칸으로
        옮긴다."""
        if not isinstance(data, dict) or "max_conversion_deposit" not in data:
            return data
        data = dict(data)
        deposit = str(data.pop("max_conversion_deposit") or "").strip()
        rent = str(data.pop("max_conversion_rent", "") or "").strip()
        if not data.get("conversion_increase_end"):
            data["conversion_increase_end"] = f"{deposit}/{rent}" if deposit or rent else ""
        data.setdefault("conversion_decrease_end", "")
        return data


class LLMScheduleItem(_Strict):
    key: str  # 예: SI1
    event: str
    apply_track_label: str
    applies_if_key: str  # 늘 적용이면 "ALL". 예: "CHANNEL=ONLINE"
    date_status: str
    starts_at: str  # "YYYY-MM-DD" 또는 "YYYY-MM-DDTHH:MM". 없으면 ""
    ends_at: str
    relative_anchor_event: str  # 상대 기간의 기준 일정. 없으면 ""
    relative_min: str
    relative_max: str
    relative_unit: str
    source_label: str  # 원문 일정 표기
    evidence_clause_ids: list[str]
    # 칸을 하나 더 넣으면 GMS가 "compiled grammar is too large"로 거절한다(411, 11/05 실측).
    # 시각 단서("16시 이후")는 그래서 LLM에 묻지 않고 convert_data가 원문에서 찾는다
    source_text: str  # 날짜가 아닌 일정 원문. 예: "추후 공지". 없으면 ""
    condition: str  # 적용 조건 문장. 없으면 ""

    @model_validator(mode="before")
    @classmethod
    def fill_old_record(cls, data: Any) -> Any:
        """이 칸이 없는 옛 처리 기록도 재생한다. 기본값을 두면 선택 칸이 되어 grammar가 커진다."""
        if isinstance(data, dict):
            return {"source_text": "", "condition": "", **data}
        return data


class LLMDataExtraction(_Strict):
    recruit_units: list[LLMRecruitUnit]
    supply_allocations: list[LLMSupplyAllocation]
    rent_conditions: list[LLMRentCondition]
    schedule_items: list[LLMScheduleItem]
    unextracted: list[str]


class LLMSelectionExtraction(_Strict):
    selection_methods: list[LLMSelectionMethod]


class LLMDocRequirement(_Strict):
    """서류 1개. 자주 안 쓰는 칸은 grammar 크기 때문에 `detail_json` 하나로 받는다(선정방식처럼)."""

    name: str  # 짧은 서류명. 예: 주민등록등본
    source_label: str  # 원문 표기
    subject: str  # 서류의 대상자. natural_key에 넣는다
    apply_track_label: str  # 경로 키. 모든 경로에 같으면 ""
    doc_stage: str
    acquire_types: list[str]
    condition_json: str  # 낼 사람의 조건식. 모든 신청자이거나 ENGINE이 아니면 ""
    method: str
    self_check_question: str  # 쓰지 않는다(-415). 항상 "". 옛 처리 기록을 재생하려고 칸은 둔다
    supports_topic_codes: list[str]  # 증빙하는 사실. P6b가 규칙 id로 푼다
    detail_json: str  # 아래 칸 중 원문에 있는 것만 담은 JSON 객체 문자열. 없으면 "{}"
    evidence_clause_ids: list[str]


# detail_json 칸(지시문에 넣는다)
DOC_DETAIL_FIELDS = {
    "requirement_group": "COMMON(공통)·ELIGIBILITY(자격 입증)·EXTRA(해당자)·POST_SELECTION(선정뒤)",
    "reason_text": "낼 사람의 조건 원문 요약(문자열)",
    "per_member": "대상자별로 내는 방식 원문(문자열). 예: 세대구성원 각각",
    "copies": "부수(정수)",
    "issue_anchor": "발급 기준일 종류",
    "issue_window": "발급 기준 {kind, days, base_date}",
    "issuer": "발급처(문자열)",
    "online_issue": "온라인 발급처·방법 원문(문자열)",
    "fill_rules": "작성 방법 원문(문자열)",
    "submit_methods": "제출 방법 원문(문자열)",
    "disqualify_notes": "미제출·잘못 낸 경우 불이익 원문(문자열)",
    "lead_time_note": "발급에 걸리는 기간 원문(문자열)",
    "lead_time_days": "발급에 걸리는 일수(정수)",
    "issue_notes": "그 밖의 발급 유의사항 원문(문자열)",
    "form_label": "양식 번호·이름 원문(문자열). 예: [별지 제1호]",
}


class LLMDocExtraction(_Strict):
    doc_requirements: list[LLMDocRequirement]


class LLMConversionRule(_Strict):
    """보증금·월임대료 전환 기준 1개. 방향마다 하나다."""

    applies_to_kind: str
    applies_to_ref: str  # 모집단위 이름·주택형 원문. NOTICE면 ""
    applies_if_key: str  # 늘 적용이면 "ALL"
    direction: str
    annual_rate: str  # 연 전환이율 소수. 예: "0.06". 공고가 정하지 않으면 ""
    step_amount: str  # 전환 단위 원 단위 정수. 없으면 ""
    limit_kind: str  # 한도 종류. 없으면 ""
    limit_value: str  # 비율은 소수, 개월은 수. 표에 있으면 표 조항 id
    rent_floor: str  # 월임대료 하한 원 단위 정수. 없으면 ""
    formula_text: str  # 계산식 원문
    rounding: str  # 끝수 처리. 원문에 없으면 NOT_STATED
    evidence_clause_ids: list[str]


class LLMConversionExtraction(_Strict):
    conversion_rules: list[LLMConversionRule]


class LLMLeaseTerm(_Strict):
    """공고 단위 임대기간(497). 숫자 칸은 원문에 없으면 ""."""

    initial_years: str  # 처음 계약 기간(년). 예: "2"
    renewals: str  # 갱신 가능 횟수
    max_years: str  # 최대 거주기간(년). 공급 대상마다 다르면 ""
    note: str  # 공급 대상별 최대 거주기간·갱신 조건 원문 요약. 없으면 ""
    evidence_clause_ids: list[str]


class LLMLeaseExtraction(_Strict):
    lease_terms: list[LLMLeaseTerm]  # 공고 전체에 하나. 원문에 없으면 []


class LLMJeonseTable(_Strict):
    """물색형 금액 기준표 1개(395). 축·셀은 grammar 크기 때문에 JSON 문자열로 받는다."""

    table_kind: str
    axes_json: str  # 예: [{"name": "region", "values": ["CAPITAL", "METRO", "PROVINCE"]}]
    cells_json: str  # 축 값을 축 순서대로 |로 이은 키. 예: {"CAPITAL|1": 120000000}
    unit: str
    source_label: str
    evidence_clause_ids: list[str]


class LLMPreferentialRate(_Strict):
    label: str  # 우대 대상 원문
    rate_point: str  # 깎아 주는 %p. 예: "0.5"
    evidence_clause_ids: list[str]


class LLMRentExample(_Strict):
    """공고의 월임대료 계산 예시 1개. 끝수 처리를 확인하는 데 쓴다."""

    principal: str  # 전세보증금 - 임대보증금, 원 단위 정수
    annual_rate_percent: str  # 예시에 쓴 연이율. 예: "1.7"
    monthly_rent: str  # 예시의 월임대료 원 단위 정수. 예시가 금액을 적지 않으면 ""
    evidence_clause_ids: list[str]


class LLMJeonseExtraction(_Strict):
    tables: list[LLMJeonseTable]
    preferential_rates: list[LLMPreferentialRate]
    formula_matches: str  # 월임대료가 (전세보증금 - 임대보증금) × 연이율 ÷ 12 이면 YES, 아니면 NO
    rounding: str  # 원문이 문장으로 말한 끝수 처리. 없으면 NOT_STATED
    examples: list[LLMRentExample]


class LLMReleaseEvent(_Strict):
    restriction_code: str
    event: str


class LLMDuplicateRestriction(_Strict):
    """다른 신청·선정·계약과 대조하는 제한 조항 1개."""

    restriction_codes: list[str]
    compare_basis: str
    same_type_source_text: str  # 비교 범위 원문. 예: "동일유형(청년) 타 매입임대주택공고"
    release_events: list[LLMReleaseEvent]  # 해제 시점. 원문에 없으면 []
    region_scope: str  # 지역 범위 원문. 없으면 ""
    evidence_clause_ids: list[str]


class LLMDuplicateExtraction(_Strict):
    duplicate_restrictions: list[LLMDuplicateRestriction]


class LLMNoticeAction(_Strict):
    """공고가 안내하는 단계별 행동 1개. 기한 날짜는 뽑지 않는다(P6b가 일정에 잇는다)."""

    action_kind: str
    apply_status: str  # 이 행동을 하는 사람의 상태 원문. 예: "서류제출 대상자"
    apply_track_label: str  # 경로 키. 모든 경로에 같으면 ""
    method_text: str  # 방법 원문 요약. 없으면 ""
    source_label: str  # 행동 이름 원문
    evidence_clause_ids: list[str]


class LLMNoticeActionExtraction(_Strict):
    notice_actions: list[LLMNoticeAction]


# 자가 확인은 없앴다(S15P31A303-392·S15P31A303-415). 칼럼 밖 조건은 UNSUPPORTED다
EXTRACTED_METHODS = (JudgmentMethod.ENGINE.value, JudgmentMethod.UNSUPPORTED.value)

# 코드값 칸 → 허용 값. 지시문에 넣는다
CODE_FIELDS: dict[str, type[StrEnum] | tuple[str, ...]] = {
    "rules.stage": RuleStage,
    "rules.scope_unit_kind": ("RANK", "TIER", "OTHER", "NONE"),
    "rules.effect_kind": EffectKind,
    "rules.grade": Grade,
    "rules.method": EXTRACTED_METHODS,
    "rules.certainty": Certainty,
    "rules.fact_source": FactSource,
    "lookup_tables.table_kind": LookupTableKind,
    "lookup_tables.unit": ("KRW", "KRW/month", "percent", "points", "other"),
    "lookup_tables.origin": LookupTableOrigin,
    "household_scopes.item": HouseholdItem,
    "household_scopes.members.relation": MEMBER_RELATIONS,
}

SELECTION_CODE_FIELDS: dict[str, type[StrEnum] | tuple[str, ...]] = {
    "selection_methods.steps": SELECTION_STEPS,
    "detail_json.rank_mode": RankMode,
    "detail_json.waitlist_validity.unit": PeriodUnit,
    "detail_json.waitlist_validity.start_event": ScheduleEvent,
}

DATA_CODE_FIELDS: dict[str, type[StrEnum] | tuple[str, ...]] = {
    "recruit_units.unit_kind": RecruitUnitKind,
    "rent_conditions.attach_kind": RentAttachKind,
    "rent_conditions.rent_structure": RentStructure,
    "rent_conditions.value_status": ValueStatus,
    "schedule_items.event": ScheduleEvent,
    "schedule_items.date_status": DateStatus,
    "schedule_items.relative_anchor_event": ScheduleEvent,
    "schedule_items.relative_unit": PeriodUnit,
}


DOC_CODE_FIELDS: dict[str, type[StrEnum] | tuple[str, ...]] = {
    "doc_requirements.subject": MemberRelation,
    "doc_requirements.doc_stage": DocStage,
    "doc_requirements.acquire_types": AcquireType,
    "doc_requirements.method": EXTRACTED_METHODS,
    "detail_json.requirement_group": RequirementGroup,
    "detail_json.issue_anchor": IssueAnchor,
    "detail_json.issue_window.kind": IssueWindowKind,
}

CONVERSION_CODE_FIELDS: dict[str, type[StrEnum] | tuple[str, ...]] = {
    "conversion_rules.applies_to_kind": ConversionTargetKind,
    "conversion_rules.direction": ConversionDirection,
    "conversion_rules.limit_kind": ConversionLimitKind,
}


DUPLICATE_CODE_FIELDS: dict[str, type[StrEnum] | tuple[str, ...]] = {
    "duplicate_restrictions.restriction_codes": RestrictionCode,
    "duplicate_restrictions.compare_basis": RestrictionCompareBasis,
    "duplicate_restrictions.release_events.event": RestrictionReleaseEvent,
}

NOTICE_ACTION_CODE_FIELDS: dict[str, type[StrEnum] | tuple[str, ...]] = {
    "notice_actions.action_kind": NoticeActionKind,
}


def list_code_values(field: str) -> list[str]:
    codes = (
        CODE_FIELDS.get(field)
        or DATA_CODE_FIELDS.get(field)
        or SELECTION_CODE_FIELDS.get(field)
        or DOC_CODE_FIELDS.get(field)
        or CONVERSION_CODE_FIELDS.get(field)
        or DUPLICATE_CODE_FIELDS.get(field)
        or NOTICE_ACTION_CODE_FIELDS[field]
    )
    return list(codes) if isinstance(codes, tuple) else [c.value for c in codes]

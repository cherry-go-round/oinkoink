"""LLM 구조화 출력(`messages.parse`의 output_format)용 모델.

받은 뒤 `convert.py`가 스키마 모델로 바꾼다.

스키마 모델(`oinkoink_ai.schema`)을 그대로 넘기지 않는 이유(PoC 154 `poc_schema.py`):
- 조건식은 재귀 트리라 구조화 출력 스키마로 쓰기 어렵다. JSON **문자열**로 받고 변환 때 검사한다.
- 선택 칸(Optional)이 많으면 "compiled grammar is too large"로 거절된다.
  값이 없으면 빈 문자열("")이다.
- id는 묶음 안 임시 키(R1·LT1·HS1)다. 공고 단위 id는 변환 때 붙인다.
- 코드값 칸도 enum이 아니라 문자열로 받는다. enum까지 넣으면 GMS가 같은 오류(400)로 거절했다(10/28).
  허용 값은 지시문에 `CODE_FIELDS`로 넣고, 스키마 모델이 변환 때 검사한다(틀리면 SCHEMA_INVALID).
- 출력은 세 가지다. 조건 묶음은 `LLMExtraction`(규칙·세대범위·값참조표), 데이터 묶음은
  `LLMDataExtraction`(모집단위·공급 배정·임대조건·일정, 230), 선정방식은 공고당 1회
  `LLMSelectionExtraction`(230)이다.
"""

from enum import StrEnum

from pydantic import BaseModel, ConfigDict

from oinkoink_ai.schema.codes import (
    Certainty,
    DateStatus,
    EffectKind,
    FactSource,
    Grade,
    HouseholdItem,
    JudgmentMethod,
    LookupTableKind,
    LookupTableOrigin,
    MemberRelation,
    PeriodUnit,
    RankMode,
    RecruitUnitKind,
    RentAttachKind,
    RentStructure,
    RuleStage,
    ScheduleEvent,
    ValueStatus,
)

# 선정 단계 코드(임시 목록, 230). 확정은 FE·BE와 논의 뒤(4.2). 목록에 없으면 OTHER
SELECTION_STEPS = (
    "ELIGIBILITY",
    "PRIORITY",
    "RANK",
    "POINTS",
    "LOTTERY",
    "APPLY_ORDER",
    "UNTIL_QUOTA",
    "OTHER",
)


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
    condition_json: str  # 조건식 JSON 문자열. method = SELF_CHECK면 ""
    base_date_json: str  # 기준일 피연산자 JSON 문자열
    effect_kind: str
    effect_value: str  # 순위 "2", 가점 "3". 없으면 ""
    grade: str
    method: str
    self_check_question: str  # SELF_CHECK일 때 예·아니오 질문. 아니면 ""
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
    "waitlist_validity": "예비자 유지기간 {value, unit, start_event}",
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
    max_conversion_deposit: str  # 최대 전환 시 보증금
    max_conversion_rent: str  # 최대 전환 시 월임대료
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


class LLMDataExtraction(_Strict):
    recruit_units: list[LLMRecruitUnit]
    supply_allocations: list[LLMSupplyAllocation]
    rent_conditions: list[LLMRentCondition]
    schedule_items: list[LLMScheduleItem]
    unextracted: list[str]


class LLMSelectionExtraction(_Strict):
    selection_methods: list[LLMSelectionMethod]


# 코드값 칸 → 허용 값. 지시문에 넣는다
CODE_FIELDS: dict[str, type[StrEnum] | tuple[str, ...]] = {
    "rules.stage": RuleStage,
    "rules.scope_unit_kind": ("RANK", "TIER", "OTHER", "NONE"),
    "rules.effect_kind": EffectKind,
    "rules.grade": Grade,
    "rules.method": JudgmentMethod,
    "rules.certainty": Certainty,
    "rules.fact_source": FactSource,
    "lookup_tables.table_kind": LookupTableKind,
    "lookup_tables.unit": ("KRW", "KRW/month", "percent", "points", "other"),
    "lookup_tables.origin": LookupTableOrigin,
    "household_scopes.item": HouseholdItem,
    "household_scopes.members.relation": MemberRelation,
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


def list_code_values(field: str) -> list[str]:
    codes = CODE_FIELDS.get(field) or DATA_CODE_FIELDS.get(field) or SELECTION_CODE_FIELDS[field]
    return list(codes) if isinstance(codes, tuple) else [c.value for c in codes]

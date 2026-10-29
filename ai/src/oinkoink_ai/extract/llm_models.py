"""LLM 구조화 출력(`messages.parse`의 output_format)용 모델.

받은 뒤 `convert.py`가 스키마 모델로 바꾼다.

스키마 모델(`oinkoink_ai.schema`)을 그대로 넘기지 않는 이유(PoC 154 `poc_schema.py`):
- 조건식은 재귀 트리라 구조화 출력 스키마로 쓰기 어렵다. JSON **문자열**로 받고 변환 때 검사한다.
- 선택 칸(Optional)이 많으면 "compiled grammar is too large"로 거절된다.
  값이 없으면 빈 문자열("")이다.
- id는 묶음 안 임시 키(R1·LT1·HS1)다. 공고 단위 id는 변환 때 붙인다.
- 코드값 칸도 enum이 아니라 문자열로 받는다. enum까지 넣으면 GMS가 같은 오류(400)로 거절했다(10/28).
  허용 값은 지시문에 `CODE_FIELDS`로 넣고, 스키마 모델이 변환 때 검사한다(틀리면 SCHEMA_INVALID).
"""

from enum import StrEnum

from pydantic import BaseModel, ConfigDict

from oinkoink_ai.schema.codes import (
    Certainty,
    EffectKind,
    FactSource,
    Grade,
    HouseholdItem,
    JudgmentMethod,
    LookupTableKind,
    LookupTableOrigin,
    MemberRelation,
    RuleStage,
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


def list_code_values(field: str) -> list[str]:
    codes = CODE_FIELDS[field]
    return list(codes) if isinstance(codes, tuple) else [c.value for c in codes]

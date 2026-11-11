"""판정 API 요청·응답 계약 초안 (Pydantic). Java → Python 판정 API(결정 82).

출처: S15P31A303-183 PoC(임지영)의 contract.py를 그대로 들였다(S15P31A303-182, 10/28). 칸 설명은
183 결과 보고서의 「판정 API 응답 필드」 표에 있다. 이름은 스키마 ver1.2·「0 용어·ID」를 따르고,
코드가 아직 없는 것(표기 태그·신청 상태)은 임시다. 182 정답 JSON(tests/fixtures/judgment_cases)이
요청·기대 응답을 이 모델로 검사한다. R1~R8 확인 전 초안이라 바뀌면 정답 JSON도 함께 고친다.
-272에서 판정 엔진 설계(-270) 6절의 C1(물을 칸 목적)·C2(공고 단위 물을 칸)·C4(신청 순위 키)를
반영했다.
"""

from __future__ import annotations

from datetime import date
from typing import Any, Literal

from pydantic import BaseModel, ConfigDict, Field, model_validator

# ---- 코드 목록 ------------------------------------------------------------

ConditionResult = Literal["MET", "NOT_MET", "NEEDS_INPUT", "NEEDS_REVIEW", "NOT_APPLICABLE"]
OverallResult = Literal["ELIGIBLE", "INELIGIBLE", "NEEDS_INPUT", "NEEDS_REVIEW"]
ReasonCode = Literal[
    "FIELD_MISSING",
    "HISTORY_NOT_SET",
    "USER_UNKNOWN",
    "CLAUSE_CONFLICT",
    # 확정도 NEEDS_REVIEW 규칙이 충족돼도 확인 필요로 덮을 때: 원문 해석이 확실하지 않음(D12, 180)
    "CLAUSE_UNCERTAIN",
    "REF_UNRESOLVED",
    # 근거가 확인되지 않음: 검증된 규칙이 없는 경로, 숫자·근거가 원문에 없는 검증 실패 규칙
    "NO_EVIDENCE",
    "BASE_DATE_UNKNOWN",
    "SCHEMA_INVALID",
    "UNSUPPORTED",
    "EXTERNAL_DEPENDENCY",
    # 세대범위에 들 수 있는 사람의 정보가 앱에 없음: 따로 등재된 배우자의 등본 사람, 답한 인원보다
    # 모자란 세대원 행, 따로 사는 부모, 계부모일 수 있는 기타 행(-662). 사용자 「모름」과 다르다
    "MEMBER_UNLISTED",
    # 결격 칼럼 규칙·재추출 전 막는 자가 확인 규칙: 계산하지 않고 직접 확인할 사항으로 낸다(-392)
    "DIRECT_CHECK",
]
# 대표 사유 우선순위: 사용자 쪽 > 공고 원문 쪽 > 시스템 쪽 (EVD-01)
REASON_SIDE = {
    "FIELD_MISSING": 0,
    "HISTORY_NOT_SET": 0,
    "USER_UNKNOWN": 0,
    "CLAUSE_CONFLICT": 1,
    "CLAUSE_UNCERTAIN": 1,
    "REF_UNRESOLVED": 1,
    "NO_EVIDENCE": 1,
    "BASE_DATE_UNKNOWN": 1,
    "SCHEMA_INVALID": 2,
    "UNSUPPORTED": 2,
    "EXTERNAL_DEPENDENCY": 2,
    "MEMBER_UNLISTED": 2,
    "DIRECT_CHECK": 1,
}
# 임시 코드 (「0 용어·ID」에 코드가 생기면 바꾼다)
Tag = Literal["INPUT_BASED", "ALL_CASES_SAME", "CONFLICT_SAME_RESULT", "TODAY_APPLY"]
# 뒤 셋은 세대원 행(`member_household_person.relation`)의 카탈로그 관계 코드다(-414 D3). 세대범위를
# 맞출 때는 HOUSEHOLD_MEMBER로 본다(`household.py`)
MemberRelation = Literal[
    "SELF",
    "SPOUSE",
    "PARENT",
    "STEP_PARENT",
    "CHILD",
    "HOUSEHOLD_MEMBER",
    "OTHER",
    "GRANDPARENT",
    "SPOUSE_PARENT_OR_GRANDPARENT",
    "GRANDCHILD",
]
NoticeStatus = Literal["JUDGED", "NOT_SUPPORTED", "NOT_READY", "ERROR"]
# 물을 칸을 묻는 까닭: 경로 식별 / 자격 / 순위 / 가점 (-270 C1)
AskPurpose = Literal["TRACK_ID", "ELIGIBILITY", "RANK", "POINTS"]
IdStatus = Literal["MATCH", "NO_MATCH", "NEED_USER_INFO", "NEED_NOTICE_CHECK"]
DocStage = Literal["APPLY", "REVIEW", "CONTRACT", "AFTER_HOUSING"]


class Model(BaseModel):
    model_config = ConfigDict(extra="forbid")


class ScopeUnit(Model):
    kind: Literal["RANK", "TIER", "OTHER"]
    value: int | str


# ---- 요청 ----------------------------------------------------------------


class Member(Model):
    """세대원 행 한 사람. 칸 이름은 세대원 행 칼럼 이름이다(카탈로그, -414).

    값 있음은 `facts`, 모름은 `unknown_fields`, 해당 없음(앞 답 때문에 묻지 않음)은
    `not_applicable_fields`, 미입력은 키 없음이다(-270 D27, -414 D5).
    """

    member_id: str
    relation: MemberRelation
    facts: dict[str, Any]
    unknown_fields: list[str] = []
    not_applicable_fields: list[str] = []


class History(Model):
    state: Literal["NONE", "NOT_SET", "UNKNOWN", "HAS"]
    records: list[dict[str, Any]] = []


class FactHistoryEntry(Model):
    """본인 칸 하나의 한 시점 값(-578, BE ADR 0020). `from`부터 적용한다.

    `value`는 `ANSWERED`일 때만 온다. 값 모양은 `facts`와 같다(지역 칸은 이름).
    """

    model_config = ConfigDict(
        extra="forbid", validate_by_name=True, validate_by_alias=True, serialize_by_alias=True
    )

    # `from`은 Python 예약어라 별칭으로 받는다
    from_: date = Field(alias="from")
    state: Literal["ANSWERED", "NOT_APPLICABLE", "UNKNOWN", "NOT_ANSWERED"]
    value: Any = None


class Person(Model):
    """본인 스냅샷. 칸 이름은 카탈로그 식별자다(-413·-414). 배우자는 행이 없어 본인 칸
    `spouse_*`로 오고, 엔진이 사람 하나로 만든다(`context.py`, -414 D3).

    값 있음 / 모름 / 해당 없음 / 미입력(키 없음)을 섞지 않는다. 0·`false`·빈 목록·선택지
    「해당 없음」(`NONE`)은 값이다(-447 D5).

    `facts`·`unknown_fields`·`not_applicable_fields`는 지금 값이다. `fact_history`는 값이 바뀐
    적 있는 본인 칸의 시점별 값이다(-624, BE -578·ADR 0020). `{칸: [{from, state, value}]}`이고
    행이 2개 이상인 칸만 온다. 엔진은 규칙을 계산할 때 그 규칙의 기준일과 같거나 앞인 `from` 중
    가장 늦은 행을 쓰고(기준일이 첫 `from`보다 앞이면 첫 행), 규칙 밖(경로 식별·서류·적용 대상)은
    공고일로 고른다. 이 칸에 없는 칸은 지금 값을 읽는다(`fact_history.py`).
    """

    profile_version: int
    facts: dict[str, Any]
    unknown_fields: list[str] = []
    not_applicable_fields: list[str] = []
    members: list[Member] = []
    history: History
    fact_history: dict[str, list[FactHistoryEntry]] = {}


class NoticeMemberAnswers(Model):
    """이 공고에서 답한 세대원(자녀) 한 사람의 공고 전용 칸. `member_id`는 요청 세대원 id다."""

    member_id: str
    facts: dict[str, Any] = {}
    unknown_fields: list[str] = []
    not_applicable_fields: list[str] = []


class NoticeAnswers(Model):
    """이 공고에서 답한 공고 전용 칸(-392 D3). 사람 스냅샷(`Person`)과 같은 꼴이고, 이 공고를
    판정할 때만 사람 스냅샷 위에 덮어 읽는다. 값 타입은 칸 타입 그대로다(불·정수·문자·날짜·목록).
    저장은 회원·공고 버전·규칙 id별 답(-309)이고, 칸 이름으로 바꿔 싣는 것은 BE다."""

    facts: dict[str, Any] = {}
    unknown_fields: list[str] = []
    not_applicable_fields: list[str] = []
    members: list[NoticeMemberAnswers] = []


class NoticeContext(Model):
    """공고별 칸. 상세 요청은 맨 위에, 묶음 요청은 items[] 안에 둔다."""

    notice_version_id: str = Field(pattern=r"^NV-\S+$")
    my_apply_track_id: str | None = None
    application_status: str | None = None  # U2 신청 상태(임시 코드)
    submitted_doc_stages: list[DocStage] = []
    # 받으려는 배점 항목 코드. 서류 선별은 이 값 대신 같은 판정의 가점 결과를 읽는다(-385, 11/03:
    # 사용자가 고르지 않고 해당 항목은 모두 받는다)
    points_selected: list[str] = []
    # 신청 선택값(주택형·모집단위·공급유형 등). 신청 순위는 키 "rank"로 보낸다(-270 C4)
    selected: dict[str, str] = {}
    # 이 공고의 공고 전용 칸 답(-392 D3). 자가 확인 답(`self_check_answers`)을 대신한다
    notice_answers: NoticeAnswers = NoticeAnswers()


class DetailRequest(NoticeContext):
    request_id: str
    judge_date: date
    person: Person
    want_trace: bool = False


class BatchRequest(Model):
    request_id: str
    judge_date: date
    person: Person
    # 한 번에 100건까지, 넘으면 Java가 나눠 보낸다(183 R7)
    items: list[NoticeContext] = Field(min_length=1, max_length=100)


# ---- 응답 ----------------------------------------------------------------


class BaseDate(Model):
    kind: Literal["NOTICE_DATE", "FIXED", "APPLY_DATE"]
    date: date


class Judged(Model):
    notice_version_id: str
    rule_revision: int
    schema_version: str
    engine_version: str
    judge_date: date
    profile_version: int
    uses_apply_date: bool
    base_dates: list[BaseDate]


class NoticeResult(Model):
    result: OverallResult
    eligible_count: int
    total_count: int
    best_apply_track_id: str | None = None


class ScopeUnitResult(Model):
    scope_unit: ScopeUnit
    result: OverallResult
    main_reason: ReasonCode | None = None


class UnitResult(Model):
    recruit_unit_id: str
    result: OverallResult


class ThresholdRef(Model):
    """기준값을 기준표에서 찾았을 때 그 출처(-284).

    축 값은 판정에 쓴 값이다(예: {"household_size": 3}).
    """

    lookup_table_id: str
    axes: dict[str, Any]
    source_label: str


class Threshold(Model):
    op: str
    value: Any
    unit: str | None = None
    ref: ThresholdRef | None = None


class DisplayPart(Model):
    field: str
    agg: Literal["sum", "max", "min", "count"] | None = None
    user_value: Any = None
    threshold: Threshold
    # 비교 하나의 참·거짓이다. 효과를 반영하지 않는다(규칙 결과 `Condition.result`와 다름)
    result: ConditionResult


class Display(Model):
    subject_label: str
    source_label: str
    target: Literal["SELF", "HOUSEHOLD", "PARENTS", "MEMBER"]
    # 비교가 하나일 때 대표 비교의 사실 칸·집계(-284). 비교가 여럿이면 parts[]에만 있다
    field: str | None = None
    agg: Literal["sum", "max", "min", "count"] | None = None
    user_value: Any = None
    threshold: Threshold | None = None
    base_date: date | None = None
    member_ids: list[str] = []
    parts: list[DisplayPart] = []


class Identification(Model):
    id_status: IdStatus
    used_fields: list[str] = []
    missing_fields: list[str] = []
    evidence_clause_ids: list[str]
    # 유형 구분 조건의 재료(-284). 조건이 없으면 비운다. 대상·원문 표시는 신청 경로 원문 표기다
    display: Display | None = None


class Condition(Model):
    rule_id: str
    # 대상 항목 코드(-284, 명세 itemCode). 엔진은 항상 채운다. 칸이 없던 응답도 읽도록 기본값을 둔다
    topic_code: str | None = None
    scope_unit: ScopeUnit | None = None
    recruit_unit_id: str | None = None
    stage: str
    grade: Literal["REQUIRED", "AUXILIARY"]
    counted: bool
    # 효과를 반영한 요건 통과 여부(233). MET = 이 규칙으로 막히지 않음, NOT_MET = 막힘.
    # 금지 규칙(CANNOT_APPLY·VOID)은 조건(금지 상태)이 거짓이면 MET이다
    result: ConditionResult
    reasons: list[ReasonCode]
    main_reason: ReasonCode | None = None
    tags: list[Tag]
    conflict_group: str | None = None
    evidence_clause_ids: list[str] = Field(min_length=1)
    missing_fields: list[str] = []
    # 모름(USER_UNKNOWN) 때문에 확인 필요가 된 칸(-414 D4). 꼴은 `missing_fields`와 같다
    # (본인 `칸`, 세대원 `member_id.칸`). 모름 칸은 다시 묻지 않아 물을 칸에는 없다
    unknown_fields: list[str] = []
    display: Display

    @model_validator(mode="after")
    def _check_reason(self) -> Condition:
        if self.result in ("NEEDS_INPUT", "NEEDS_REVIEW"):
            if not self.reasons or self.main_reason is None:
                raise ValueError(
                    f"{self.rule_id}: {self.result}이면 사유와 대표 사유가 있어야 한다"
                )
        if self.main_reason is not None:
            if self.main_reason not in self.reasons:
                raise ValueError(f"{self.rule_id}: 대표 사유가 사유 목록에 없다")
            best = min(REASON_SIDE[r] for r in self.reasons)
            if REASON_SIDE[self.main_reason] != best:
                raise ValueError(
                    f"{self.rule_id}: 대표 사유가 "
                    "사용자 쪽 > 공고 원문 쪽 > 시스템 쪽 순서가 아니다"
                )
        return self


class AskField(Model):
    order: int
    purpose: AskPurpose
    kind: Literal["FIELD", "MEMBER_FIELD", "SELECTED", "HISTORY"]
    field: str | None = None
    member_id: str | None = None
    for_rule_ids: list[str] = []
    scope_unit: ScopeUnit | None = None

    @model_validator(mode="after")
    def _check_rules(self) -> AskField:
        # 경로 식별 칸은 규칙이 아니라 경로의 유형 구분 조건에서 나온다
        if self.purpose != "TRACK_ID" and not self.for_rule_ids:
            raise ValueError(f"{self.purpose} 칸은 근거 규칙(for_rule_ids)이 있어야 한다")
        return self


class NoticeAskField(AskField):
    """공고 단위로 합친 물을 칸(-270 C2). 같은 칸을 쓰는 경로를 모두 단다."""

    apply_track_ids: list[str] = Field(min_length=1)


class Rank(Model):
    state: Literal["RANKED", "UNDETERMINED", "NONE", "LOTTERY", "NO_RANK_STEP"]
    value: int | None = None
    basis_rule_ids: list[str] = []
    evidence_clause_ids: list[str] = []


class PointItem(Model):
    """배점 항목 하나(-270 C3). 구간별 규칙 여러 개(청약 24·12·6회 → 3·2·1점)를 한 항목으로
    묶는다."""

    item_code: str
    # 배점표 원문 항목 이름(규칙 points_item_label, 없으면 첫 규칙 원문)
    label: str
    # 얻은 점수(감점은 음수). NOT_MET은 0, UNDETERMINED는 비움
    points: int | None = None
    # 묶인 규칙 점수 중 최댓값. 감점 항목은 0(D26)
    max_points: int
    state: Literal["SCORED", "NOT_MET", "UNDETERMINED"]
    rule_ids: list[str] = Field(min_length=1)
    missing_fields: list[str] = []
    # UNDETERMINED의 사유. 대표 사유 고르기는 Condition과 같다
    reasons: list[ReasonCode] = []
    main_reason: ReasonCode | None = None
    evidence_clause_ids: list[str]
    proof_doc_requirement_ids: list[str] = []

    @model_validator(mode="after")
    def _check_reason(self) -> PointItem:
        if self.state == "UNDETERMINED" and (not self.reasons or self.main_reason is None):
            raise ValueError(f"{self.item_code}: UNDETERMINED면 사유와 대표 사유가 있어야 한다")
        if self.main_reason is not None and self.main_reason not in self.reasons:
            raise ValueError(f"{self.item_code}: 대표 사유가 사유 목록에 없다")
        return self


class Points(Model):
    applicable: bool
    items: list[PointItem] = []
    total_known: int | None = None
    max: int | None = None
    undetermined: bool | None = None


class DocItem(Model):
    doc_requirement_id: str
    member_id: str | None = None
    decision: Literal["REQUIRED", "NOT_REQUIRED", "CHECK_NEEDED"]
    # SELF_CHECK: 공고 전용 확인 안내 서류(-385, 11/03 질문 구조 수정으로 묻지 않음)
    reason: (
        Literal["INFO_MISSING", "POINTS_NOT_SELECTED", "EXPR_ERROR", "REGIONAL_GUIDE", "SELF_CHECK"]
        | None
    ) = None
    missing_fields: list[str] = []
    preview: bool = False


class Documents(Model):
    stage: DocStage
    next_stage: DocStage | None = None
    items: list[DocItem]


class CheckColumn(Model):
    key: str
    # 카탈로그 이름(고정 이름, AI가 만든 문장이 아니다)
    name: str


class CheckGuide(Model):
    """자동 판정에 넣지 않은 신청 제한 조건(-392). 결격 칼럼 규칙과, 재추출 전 막는 효과의
    자가 확인 규칙(D1)이다. 종합에서 빠지고(counted false) 화면은 직접 확인할 사항으로 보인다.
    안내 문장은 만들지 않는다(D2). 칼럼과 근거 조항만 낸다."""

    rule_id: str
    stage: str
    scope_unit: ScopeUnit | None = None
    # 결격 칼럼. 옛 자가 확인 규칙은 칼럼이 없어 비어 있다
    columns: list[CheckColumn] = []
    evidence_clause_ids: list[str] = Field(min_length=1)


class Track(Model):
    apply_track_id: str
    identification: Identification
    result: OverallResult
    best_scope_unit: ScopeUnit | None = None
    main_reason: ReasonCode | None = None
    decisive_rule_ids: list[str] = []
    scope_units: list[ScopeUnitResult] = []
    units: list[UnitResult] = []
    conditions: list[Condition]
    fields_to_ask: list[AskField]
    rank: Rank | None = None
    points: Points | None = None
    documents: Documents | None = None
    check_guides: list[CheckGuide] = []


class Applies(Model):
    object: Literal["RENT_CONDITION", "SCHEDULE_ITEM"]
    id: str
    applies: Literal["TRUE", "FALSE", "UNKNOWN"]
    missing_fields: list[str] = []


class DetailResponse(Model):
    status: NoticeStatus
    judged: Judged | None = None
    notice: NoticeResult | None = None
    tracks: list[Track] = []
    # 공고 단위 합친 물을 칸(-270 C2·D24). 경로별 목록은 tracks[].fields_to_ask
    fields_to_ask: list[NoticeAskField] = []
    applies: list[Applies] = []
    trace: dict[str, Any] | None = None

    @model_validator(mode="after")
    def _check_status(self) -> DetailResponse:
        if self.status == "JUDGED" and (
            self.judged is None or self.notice is None or not self.tracks
        ):
            raise ValueError("JUDGED면 judged·notice·tracks가 있어야 한다")
        if self.status != "JUDGED" and (self.notice is not None or self.tracks):
            raise ValueError(f"{self.status}이면 결과 칸을 싣지 않는다")
        return self


class TrackSummary(Model):
    apply_track_id: str
    result: OverallResult
    best_scope_unit: ScopeUnit | None = None
    # 353: 지원 가능 여부와 독립적인 신청자 유형 식별. 이전 응답도 받을 수 있도록 선택 칸이다.
    id_status: IdStatus | None = None


class BatchItem(Model):
    notice_version_id: str
    status: NoticeStatus
    judged: Judged | None = None
    notice: NoticeResult | None = None
    tracks_summary: list[TrackSummary] = []

    @model_validator(mode="after")
    def _check_status(self) -> BatchItem:
        if (self.status == "JUDGED") != (self.notice is not None):
            raise ValueError("JUDGED일 때만 notice를 싣는다")
        return self


class BatchResponse(Model):
    request_id: str
    results: list[BatchItem]

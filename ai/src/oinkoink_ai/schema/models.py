"""추출 결과 객체 모델. 스키마 ver1.5 4.3의 주 객체 18개 + 정정 요약(3.2 P20)이다.

3.2에서 채택한 칸 변경(P20~P34)을 넣었다(278). P32(기준일 후보)는 칸을 더하지 않는다.
● 필수 칸은 기본값 없이, ○ 선택 칸은 None 기본값으로 둔다.
4.3에 "~이면 필수"라고 적힌 조건은 각 모델의 model_validator가 검사한다.
객체 사이 참조(규칙 → 경로 등)와 숫자 원문 대조는 검증 단계(227)가 한다.
보조 객체 4개(매핑표·수집시도·근거 연결·의존 역인덱스)는 저장(228)·수집기에서 정한다.
"""

from __future__ import annotations

from datetime import date, datetime
from typing import Annotated, Any, Literal

from pydantic import BeforeValidator, Field, model_validator

from oinkoink_ai.schema.codes import (
    AcquireType,
    Agency,
    ApplicantType,
    ApplyUnit,
    Certainty,
    ChangeItemKind,
    ChangeKind,
    ChangeSummaryStatus,
    ClauseKind,
    CollectStatus,
    ConversionDirection,
    ConversionLimitKind,
    ConversionTargetKind,
    DateStatus,
    DocStage,
    DocTableStatus,
    DocumentKind,
    EffectKind,
    FactSource,
    FailureReason,
    FileFormat,
    Grade,
    GroupingBasis,
    HouseFixing,
    HouseholdItem,
    IssueAnchor,
    IssueWindowKind,
    JudgmentMethod,
    LegalType,
    LocatorKind,
    LookupTableKind,
    LookupTableOrigin,
    MemberRelation,
    NoticeActionKind,
    NoticeDateCertainty,
    PeriodUnit,
    PostStatus,
    ProcessingFailureDetail,
    ProcessingStatus,
    RankMode,
    RecruitUnitKind,
    RentAttachKind,
    RentStructure,
    RequirementGroup,
    RestrictionCode,
    RestrictionCompareBasis,
    RestrictionReleaseEvent,
    RestrictionTarget,
    RowCoordSource,
    RuleStage,
    ScheduleEvent,
    SchedulePattern,
    ScopeUnitKind,
    SelectionStep,
    SelfCheckAnswerType,
    SupplyClass,
    SupplyFrame,
    TimeQualifier,
    ValidationStatus,
    ValueStatus,
)
from oinkoink_ai.schema.expr import Expr, Operand, SchemaModel

# 공고 버전 schema_version 값. 판정 엔진은 모르는 버전을 계산하지 않고 NEEDS_REVIEW로 낸다
# (judgment/gate.py)
SCHEMA_VERSION = "1.5"

# 식별자. 4.1 접두사로 종류를 표시한다
NoticeVersionId = Annotated[str, Field(pattern=r"^NV-\S+$")]
DocumentId = Annotated[str, Field(pattern=r"^DOC-\S+$")]
ClauseId = Annotated[str, Field(pattern=r"^C-\S+$")]
RuleId = Annotated[str, Field(pattern=r"^R-\S+$")]
ApplyTrackId = Annotated[str, Field(pattern=r"^AT-\S+$")]
RecruitGroupId = Annotated[str, Field(pattern=r"^RG-\S+$")]
RecruitUnitId = Annotated[str, Field(pattern=r"^RU-\S+$")]
HouseId = Annotated[str, Field(pattern=r"^HO-\S+$")]
SupplyAllocationId = Annotated[str, Field(pattern=r"^SA-\S+$")]
SelectionMethodId = Annotated[str, Field(pattern=r"^SM-\S+$")]
HouseholdScopeId = Annotated[str, Field(pattern=r"^HS-\S+$")]
LookupTableId = Annotated[str, Field(pattern=r"^LT-\S+$")]
RentConditionId = Annotated[str, Field(pattern=r"^RC-\S+$")]
ConversionRuleId = Annotated[str, Field(pattern=r"^CV-\S+$")]
DocRequirementId = Annotated[str, Field(pattern=r"^DR-\S+$")]
ScheduleItemId = Annotated[str, Field(pattern=r"^SI-\S+$")]
NoticeActionId = Annotated[str, Field(pattern=r"^NA-\S+$")]
DuplicateRestrictionId = Annotated[str, Field(pattern=r"^DX-\S+$")]
ChangeSummaryId = Annotated[str, Field(pattern=r"^CS-\S+$")]

EvidenceClauseIds = Annotated[list[ClauseId], Field(min_length=1)]
# 적용 조건 키. 여러 값은 쉼표(RANK=2,3). |는 natural_key 칸 구분자라 쓰지 않는다(3.2 P30)
AppliesIfKey = Annotated[str, Field(pattern=r"^[^|]*$")]
RuleRevision = Annotated[int, Field(ge=0)]


def _parse_date_or_datetime(value: Any) -> Any:
    """날짜만 있으면 date, 시각이 있으면 datetime(4.1: 날짜만 있으면 시각을 붙이지 않는다)."""
    if isinstance(value, str):
        return datetime.fromisoformat(value) if "T" in value else date.fromisoformat(value)
    return value


DateOrDateTime = Annotated[date | datetime, BeforeValidator(_parse_date_or_datetime)]


def _require(is_required: bool, value: Any, message: str) -> None:
    if is_required and (value is None or value == []):
        raise ValueError(message)


def _require_reasons(status: ValidationStatus, reasons: list[FailureReason] | None) -> None:
    _require(
        status == ValidationStatus.UNRESOLVED, reasons, "UNRESOLVED면 failure_reasons 1개 이상"
    )


class ExtractedModel(SchemaModel):
    """SYS-05가 뽑는 객체 공통. 행 키 = (식별자, rule_revision)(4.1, 결정 66).

    rule_revision은 ●이지만 4.5 예시가 이 칸을 생략하므로 기본값 0(최초 차수)을 둔다.
    """

    rule_revision: RuleRevision = 0


# 객체 안의 작은 객체


class ScopeUnit(SchemaModel):
    """적용단위. 예: {"kind": "RANK", "value": 2}"""

    kind: ScopeUnitKind
    value: int | str


class Effect(SchemaModel):
    """{kind, value} 또는 {kind, formula}."""

    kind: EffectKind
    value: int | float | str | None = None
    formula: str | None = None


class WaitlistValidity(SchemaModel):
    """예비자 유지기간. 예: {"value": 60, "unit": "DAYS", "start_event": "WINNER_ANNOUNCE"}

    공고가 「유효기간은 별도로 없음·영구」라고 하면 {"no_limit": true}이고 세 칸은 비운다(497).
    """

    value: int | None = None
    unit: PeriodUnit | None = None
    start_event: ScheduleEvent | None = None
    no_limit: bool = False

    @model_validator(mode="after")
    def _check_period(self) -> WaitlistValidity:
        if self.no_limit:
            if self.value is not None or self.unit is not None or self.start_event is not None:
                raise ValueError("no_limit이면 value·unit·start_event를 비운다")
        elif self.value is None or self.unit is None or self.start_event is None:
            raise ValueError("no_limit이 아니면 value·unit·start_event 필수")
        return self


class HouseholdMember(SchemaModel):
    """포함 구성원 규칙. condition은 세대원 한 사람에 대한 조건식이다."""

    relation: MemberRelation
    condition: Expr | None = None


class LookupAxis(SchemaModel):
    """예: {"name": "household_size", "values": [1, 2, 3]}"""

    name: str
    values: list[int | float | str]


class DepositBreakdown(SchemaModel):
    down_payment: int
    balance: int


class MarketRateRatio(SchemaModel):
    """시세 대비 비율. 예: {"min": 0.4, "max": 0.5, "source_text": "시중 시세 40~50%"}"""

    min: float
    max: float
    source_text: str


class LeaseTerm(SchemaModel):
    initial_years: int | None = None
    renewals: int | None = None
    max_years: int | None = None
    note: str | None = None


class ConversionTarget(SchemaModel):
    """전환 기준 applies_to. ref는 kind에 따라 공고 버전·모집단위 id 또는 주택형."""

    kind: ConversionTargetKind
    ref: str


class ConversionLimit(SchemaModel):
    kind: ConversionLimitKind
    value: int | float | str


class IssueWindow(SchemaModel):
    """발급 기준. base_date = 정정공고 등이 밝힌 발급 기준 날짜(3.2 P23)."""

    kind: IssueWindowKind
    days: int | None = None
    base_date: date | None = None

    @model_validator(mode="after")
    def _check_days(self) -> IssueWindow:
        _require(self.kind == IssueWindowKind.WITHIN_DAYS, self.days, "WITHIN_DAYS면 days 필수")
        return self


class FormRef(SchemaModel):
    """{document_id, page_from, page_to} 또는 {document_id}."""

    document_id: DocumentId
    page_from: int | None = None
    page_to: int | None = None


class RelativePeriod(SchemaModel):
    """상대 기간. 예: {"anchor_event": "APPLY", "min_value": 4, "unit": "WEEKS"}"""

    anchor_event: ScheduleEvent
    min_value: int | None = None
    max_value: int | None = None
    unit: PeriodUnit


# 주 객체 18개


class NoticeVersion(SchemaModel):
    """공고 버전."""

    notice_version_id: NoticeVersionId
    notice_id: str
    version_no: int = Field(ge=1)
    previous_version_id: NoticeVersionId | None = None
    is_current: bool
    agency: Agency
    source_notice_ids: list[str]
    source_post_key: str
    post_url: str
    post_snapshot_s3_key: str | None = None
    post_snapshot_hash: str | None = None
    post_status: PostStatus
    grouping_basis: GroupingBasis
    revision_reason: str | None = None
    title: str
    supply_frame: SupplyFrame
    house_fixing: HouseFixing | None = None
    legal_type: LegalType
    product_key: str
    schedule_pattern: SchedulePattern | None = None
    doc_table_status: DocTableStatus
    notice_date: date
    notice_date_certainty: NoticeDateCertainty
    collect_status: CollectStatus
    processing_status: ProcessingStatus
    processing_failure_detail: ProcessingFailureDetail | None = None
    is_revision: bool
    waitlist_inherited_from: str | None = None
    schema_version: Literal["1.5"]
    rule_revision: RuleRevision = 0

    @model_validator(mode="after")
    def _check_conditional_fields(self) -> NoticeVersion:
        _require(
            self.processing_status == ProcessingStatus.FAILED,
            self.processing_failure_detail,
            "processing_status = FAILED면 processing_failure_detail 필수",
        )
        _require(self.is_revision, self.revision_reason, "정정 버전이면 revision_reason 필수")
        return self


class Document(SchemaModel):
    """문서(파일 1개 = 1행)."""

    document_id: DocumentId
    notice_version_id: NoticeVersionId
    document_kind: DocumentKind
    file_format: FileFormat
    source_label: str
    source_category_label: str | None = None
    source_url: str
    # 받지 않은 첨부(카탈로그 등, 원본 URL만 남김)는 비어 있다(294). 파싱하는 문서는 늘 채운다
    s3_key: str | None = None
    content_hash: str | None = None
    page_count: int | None = None
    parse_result_s3_key: str | None = None
    # HWP·HWPX를 바꾼 보기용 PDF 키(`converted/…`, 523). 바꾸지 않았거나 실패하면 비어 있다
    converted_s3_key: str | None = None
    # 평면도 이미지의 주택형 기관 원값("31A(청년)", "49A", "36L", 623). 다른 문서는 비어 있다
    house_type: str | None = None
    # 평면도가 속한 단지 이름 원값(628). 여러 단지 공고에서 단지별로 나눈다. 모르면 비어 있다
    complex_name: str | None = None
    # 평면도를 공급 주택형에 잇는 주택형 키(799). 적재 단계가 채운다. 다른 문서는 비어 있다
    house_type_key: str | None = None
    collected_at: datetime
    added_by_retry: bool | None = None


class Clause(SchemaModel):
    """조항. Upstage 블록·재분할 항목·PDF 표 행·첨부 표의 행이 각각 1행이다."""

    clause_id: ClauseId
    document_id: DocumentId
    locator_kind: LocatorKind
    page_index: int | None = Field(default=None, ge=0)
    printed_page: str | None = None
    bbox: (
        Annotated[list[Annotated[float, Field(ge=0, le=1)]], Field(min_length=4, max_length=4)]
        | None
    ) = None
    table_index: int | None = None
    parent_clause_id: ClauseId | None = None
    sheet_name: str | None = None
    row_index: int | None = Field(default=None, ge=1)
    row_coord_source: RowCoordSource | None = None  # PDF_TABLE_ROW만(3.2 P26)
    text: str
    section_path: list[str]
    clause_kind: ClauseKind
    topic: str
    text_hash: str
    rule_revision: RuleRevision = 0

    @model_validator(mode="after")
    def _check_locator_fields(self) -> Clause:
        is_pdf = self.locator_kind in (LocatorKind.PDF_BLOCK, LocatorKind.PDF_TABLE_ROW)
        _require(is_pdf, self.page_index, "PDF_BLOCK·PDF_TABLE_ROW면 page_index 필수")
        if self.row_coord_source is not None and self.locator_kind != LocatorKind.PDF_TABLE_ROW:
            raise ValueError("row_coord_source는 PDF_TABLE_ROW에만 쓴다")
        _require(
            self.locator_kind == LocatorKind.PDF_TABLE_ROW,
            self.table_index,
            "PDF_TABLE_ROW면 table_index 필수",
        )
        _require(
            self.locator_kind == LocatorKind.SHEET_ROW,
            self.sheet_name,
            "SHEET_ROW면 sheet_name 필수",
        )
        return self


class ApplyTrack(ExtractedModel):
    """신청 경로(신청자 유형 × 공급구분 × 기준그룹)."""

    apply_track_id: ApplyTrackId
    notice_version_id: NoticeVersionId
    applicant_type: ApplicantType
    supply_class: SupplyClass
    criteria_group: str
    apply_unit: ApplyUnit
    type_condition: Expr | None = None
    source_label: str
    evidence_clause_ids: EvidenceClauseIds
    natural_key: str


class RecruitGroup(ExtractedModel):
    """모집 구분. 공고가 나눈 덩어리가 없으면 공고 전체 1개."""

    recruit_group_id: RecruitGroupId
    notice_version_id: NoticeVersionId
    name: str
    total_units: int | None = None
    display_order: int
    evidence_clause_ids: EvidenceClauseIds
    natural_key: str


class RecruitUnit(ExtractedModel):
    """모집단위(단지·주택군·지역)."""

    recruit_unit_id: RecruitUnitId
    notice_version_id: NoticeVersionId
    recruit_group_id: RecruitGroupId
    unit_kind: RecruitUnitKind
    name: str
    sido: str | None = None
    sigungu: str | None = None
    gu: str | None = None
    owner_label: str | None = None
    location: Annotated[list[float], Field(min_length=2, max_length=2)] | None = None
    criteria_group: str
    evidence_clause_ids: EvidenceClauseIds
    natural_key: str


class House(ExtractedModel):
    """주택(호별형)."""

    house_id: HouseId
    notice_version_id: NoticeVersionId
    recruit_unit_id: RecruitUnitId
    address: str
    building_name: str | None = None
    dong: str | None = None
    ho: str | None = None
    exclusive_area_m2: float | None = None
    # 일부 칸을 못 읽어도 행을 남기고 이 칸으로 표시한다(3.2 P31, 결정 59)
    validation_status: ValidationStatus
    failure_reasons: list[FailureReason] | None = None
    evidence_clause_ids: EvidenceClauseIds
    natural_key: str

    @model_validator(mode="after")
    def _check_conditional_fields(self) -> House:
        _require_reasons(self.validation_status, self.failure_reasons)
        return self


class SupplyAllocation(ExtractedModel):
    """공급 배정(모집단위 × 주택형 × 신청 경로 → 호수). 호수 0인 행은 만들지 않는다(P19)."""

    supply_allocation_id: SupplyAllocationId
    notice_version_id: NoticeVersionId
    recruit_unit_id: RecruitUnitId | None = None
    house_type: str
    apply_track_id: ApplyTrackId
    units: int = Field(ge=1)
    waitlist_units: int | None = None
    # 여러 경로가 같은 물량을 나눠 쓰면 같은 묶음 id. units에는 나눠 쓰는 총수를 적는다(3.2 P33)
    allocation_group_id: str | None = None
    evidence_clause_ids: EvidenceClauseIds
    natural_key: str


class Rule(ExtractedModel):
    """규칙. condition은 method = SELF_CHECK이면 비우고, 그 밖에는 필수다."""

    rule_id: RuleId
    notice_version_id: NoticeVersionId
    apply_track_id: ApplyTrackId | None = None
    evidence_clause_ids: EvidenceClauseIds
    stage: RuleStage
    scope_unit: ScopeUnit | None = None
    subject_label: str
    household_scope_id: HouseholdScopeId | None = None
    condition: Expr | None = None
    base_date: Operand
    effect: Effect
    grade: Grade
    method: JudgmentMethod
    self_check_question: str | None = None
    self_check_answer_type: SelfCheckAnswerType | None = None
    self_check_options: list[str] | None = None
    certainty: Certainty
    conflict_group: str | None = None
    fact_source: FactSource
    validation_status: ValidationStatus
    failure_reasons: list[FailureReason] | None = None
    # 배점 항목 코드·원문 이름(3.2 P34). 같은 항목 안에서는 하나만 친다. 요청 points_selected와
    # 같은 코드다. ADD_POINTS·SUBTRACT_POINTS면 필수(229에서 켬, 추출은 topic_code로 채운다)
    points_item: str | None = None
    points_item_label: str | None = None
    # 원문이 "중복 대상은 하나만 인정"이라 한 배점표 항목. 코드는 서류 선별이 따로 읽어 나눠 두고,
    # 같은 묶음은 합계에 가장 높은 점수 하나만 더한다(396). 코드에서 채우고 LLM은 내지 않는다
    points_exclusive_group: str | None = None
    source_order: int
    source_label: str
    # 조건이 보는 사실(화면 항목 코드, 352). natural_key는 버전 비교용 키라 화면에 쓰지 않는다.
    # 칸이 생기기 전에 저장한 규칙은 비어 있다
    topic_code: str | None = None
    natural_key: str

    @model_validator(mode="after")
    def _check_conditional_fields(self) -> Rule:
        is_self_check = self.method == JudgmentMethod.SELF_CHECK
        if is_self_check and self.condition is not None:
            raise ValueError("method = SELF_CHECK면 condition을 비운다")
        _require(not is_self_check, self.condition, "condition 필수(SELF_CHECK 제외)")
        _require(is_self_check, self.self_check_question, "SELF_CHECK면 self_check_question 필수")
        _require(
            self.self_check_answer_type == SelfCheckAnswerType.CHOICE,
            self.self_check_options,
            "CHOICE면 self_check_options 필수",
        )
        _require(
            self.effect.kind in (EffectKind.ADD_POINTS, EffectKind.SUBTRACT_POINTS),
            self.points_item,
            "ADD_POINTS·SUBTRACT_POINTS면 points_item 필수(3.2 P34)",
        )
        _require_reasons(self.validation_status, self.failure_reasons)
        return self


class SelectionMethod(ExtractedModel):
    """선정방식(신청 경로당 1행)."""

    selection_method_id: SelectionMethodId
    apply_track_id: ApplyTrackId
    recruit_group_id: RecruitGroupId | None = None
    steps: list[SelectionStep]
    tie_breaker: str | None = None
    priority_ratio: float | None = None
    shortfall_transfer: str | None = None
    rejected_transfer: str | None = None
    # 전환 원문이 가리키는 일반공급 경로. LLM이 아니라 P6b가 채운다(304)
    shortfall_transfer_track_id: ApplyTrackId | None = None
    rejected_transfer_track_id: ApplyTrackId | None = None
    rank_mode: RankMode | None = None
    rank_changeable: bool | None = None
    points_max: int | None = None
    effect_combination: str | None = None
    points_condition: Expr | None = None
    waitlist_validity: WaitlistValidity | None = None
    evidence_clause_ids: EvidenceClauseIds

    @model_validator(mode="after")
    def _check_conditional_fields(self) -> SelectionMethod:
        _require(
            self.rank_mode == RankMode.APPLICANT_CHOICE,
            self.rank_changeable,
            "APPLICANT_CHOICE면 rank_changeable 필수",
        )
        return self


class HouseholdScope(ExtractedModel):
    """세대범위정의."""

    household_scope_id: HouseholdScopeId
    notice_version_id: NoticeVersionId
    apply_track_id: ApplyTrackId | None = None
    item: HouseholdItem
    applies_when: Expr | None = None
    members: list[HouseholdMember]
    exceptions: list[dict[str, Any]] | None = None
    source_label: str
    evidence_clause_ids: EvidenceClauseIds
    # 버전 사이에 같은 범위를 찾는 키(3.2 P22): {경로 표기}|{item}|{구성원 관계(정렬)}.
    # 같은 경로·항목인데 적용 조건만 다른 범위가 있으면 끝에 조건식 해시 8자를 붙인다
    natural_key: str


class LookupTable(ExtractedModel):
    """값참조표. 축이 둘 이상이면 cells 키를 축 순서대로 |로 잇는다(예: "CAPITAL|1")."""

    lookup_table_id: LookupTableId
    notice_version_id: NoticeVersionId
    table_kind: LookupTableKind
    # 원본 표 조항. 표가 여러 조항(쪽)에 걸치면 모두 적는다(3.2 P27). 첫 번째가 대표 조항이다
    source_clause_ids: EvidenceClauseIds
    axes: list[LookupAxis]
    cells: dict[str, int | float | str]
    unit: str
    origin: LookupTableOrigin
    source_label: str
    evidence_clause_ids: EvidenceClauseIds
    natural_key: str


class RentCondition(ExtractedModel):
    """임대조건 행."""

    rent_condition_id: RentConditionId
    notice_version_id: NoticeVersionId
    attach_kind: RentAttachKind
    recruit_unit_id: RecruitUnitId | None = None
    house_type: str | None = None
    house_id: HouseId | None = None
    apply_track_id: ApplyTrackId | None = None
    applies_if: Expr | None = None
    applies_if_key: AppliesIfKey
    rent_structure: RentStructure
    exclusive_area_m2: float | None = None
    deposit: int | None = None
    monthly_rent: int | None = None
    deposit_breakdown: DepositBreakdown | None = None
    # 「최대 전환 시」 끝점. max = 보증금을 가장 많이 올린 때(증액),
    # min = 가장 많이 내린 때(감액, 754)
    max_conversion_deposit: int | None = None
    max_conversion_rent: int | None = None
    min_conversion_deposit: int | None = None
    min_conversion_rent: int | None = None
    installment_initial: int | None = None
    market_rate_ratio: MarketRateRatio | None = None
    lease_term: LeaseTerm | None = None
    value_status: ValueStatus
    amount_basis_date: date
    amount_basis_note: str | None = None
    evidence_clause_ids: EvidenceClauseIds
    natural_key: str

    @model_validator(mode="after")
    def _check_conditional_fields(self) -> RentCondition:
        _require(
            self.attach_kind != RentAttachKind.NOTICE,
            self.recruit_unit_id,
            "attach_kind가 NOTICE가 아니면 recruit_unit_id 필수",
        )
        return self


class ConversionRule(ExtractedModel):
    """전환 기준. 규정이 없는 공고는 만들지 않는다."""

    conversion_rule_id: ConversionRuleId
    notice_version_id: NoticeVersionId
    applies_to: ConversionTarget
    applies_if: Expr | None = None
    applies_if_key: AppliesIfKey
    direction: ConversionDirection
    annual_rate: float | None = None
    step_amount: int | None = None
    limit: ConversionLimit | None = None
    rent_floor: int | None = None
    target_restriction: Expr | None = None
    formula_text: str | None = None
    rounding: str
    evidence_clause_ids: EvidenceClauseIds
    natural_key: str


class DocRequirement(ExtractedModel):
    """서류요건. condition(required_if)을 비우면 모든 신청자."""

    doc_requirement_id: DocRequirementId
    notice_version_id: NoticeVersionId
    apply_track_id: ApplyTrackId | None = None
    name: str
    source_label: str
    requirement_group: RequirementGroup | None = None
    condition: Expr | None = None
    exception: Expr | None = None
    household_scope_id: HouseholdScopeId | None = None
    per_member: str | None = None
    copies: int | None = None
    doc_stage: DocStage
    supports_rule_ids: list[RuleId] | None = None
    reason_text: str | None = None
    issue_anchor: IssueAnchor | None = None
    issue_window: IssueWindow | None = None
    issuer: str | None = None
    acquire_types: list[AcquireType] = Field(min_length=1)
    form_ref: FormRef | None = None
    online_issue: str | None = None
    fill_rules: str | None = None
    submit_methods: str | None = None
    disqualify_notes: str | None = None
    lead_time_note: str | None = None
    lead_time_days: int | None = None
    issue_notes: str | None = None
    # MyMy 대체 가능은 acquire_types의 MYMY 하나로만 표시한다(3.2 P24, mymy_available 칸 삭제)
    method: JudgmentMethod
    self_check_question: str | None = None
    validation_status: ValidationStatus
    evidence_clause_ids: EvidenceClauseIds
    # 대상자(SELF·세대원 관계)를 키에 넣는다. 정정 뒤 같은 서류를 찾아 체크를 유지한다(3.2 P21)
    natural_key: str

    @model_validator(mode="after")
    def _check_conditional_fields(self) -> DocRequirement:
        _require(
            self.method == JudgmentMethod.SELF_CHECK,
            self.self_check_question,
            "SELF_CHECK면 self_check_question 필수",
        )
        return self


class ScheduleItem(ExtractedModel):
    """일정. 원문에 없는 날짜를 만들지 않는다."""

    schedule_item_id: ScheduleItemId
    notice_version_id: NoticeVersionId
    recruit_group_id: RecruitGroupId | None = None
    event: ScheduleEvent
    apply_track_id: ApplyTrackId | None = None
    applies_if: Expr | None = None
    applies_if_key: AppliesIfKey
    date_status: DateStatus
    starts_at: DateOrDateTime | None = None
    ends_at: DateOrDateTime | None = None
    relative_period: RelativePeriod | None = None
    time_qualifier: TimeQualifier | None = None  # 시각의 단서("16시 이후")
    source_text: str | None = None  # 날짜가 아닌 일정 원문("추후 공지", "신청일로부터 4주")
    condition: str | None = None  # 적용 조건 문장("서류제출 대상자로 선정된 경우에만 제출")
    source_order: int
    source_label: str
    evidence_clause_ids: EvidenceClauseIds
    natural_key: str


class NoticeAction(ExtractedModel):
    """공고 행동(공고가 안내하는 단계별 행동 1개 = 1행)."""

    notice_action_id: NoticeActionId
    notice_version_id: NoticeVersionId
    action_kind: NoticeActionKind
    apply_status: str
    apply_track_id: ApplyTrackId | None = None
    deadline_schedule_item_id: ScheduleItemId | None = None
    method_text: str | None = None
    doc_requirement_ids: list[DocRequirementId] | None = None
    source_label: str
    source_order: int
    # 기한·방법 칸을 못 읽어도 행을 남기고 이 칸으로 표시한다(3.2 P31, 결정 59)
    validation_status: ValidationStatus
    failure_reasons: list[FailureReason] | None = None
    evidence_clause_ids: EvidenceClauseIds
    natural_key: str

    @model_validator(mode="after")
    def _check_conditional_fields(self) -> NoticeAction:
        _require_reasons(self.validation_status, self.failure_reasons)
        return self


class ReleaseEvent(SchemaModel):
    """중복 제한 코드 1개의 해제 사건(3.2 P28). 해제 사건이 둘이면(계약 또는 예비 지위 종료) 2행."""

    restriction_code: RestrictionCode
    event: RestrictionReleaseEvent


class DuplicateRestriction(ExtractedModel):
    """중복 제한(중복신청·선정·계약 제한 조항 1개 = 1행). 판정 규칙이 아니라 대조용 값이다."""

    duplicate_restriction_id: DuplicateRestrictionId
    notice_version_id: NoticeVersionId
    restriction_codes: list[RestrictionCode] = Field(min_length=1)
    same_type_source_text: str | None = None
    # 원문에 상품 열거가 있으면 same_type_product_keys가 실제 비교 범위다.
    # compare_basis보다 앞선다(3.2 P29)
    same_type_product_keys: list[str] | None = None
    compare_basis: RestrictionCompareBasis
    release_events: list[ReleaseEvent] | None = None
    waitlist_selection_method_id: SelectionMethodId | None = None
    region_scope: str | None = None
    target: RestrictionTarget
    source_conflict: bool
    validation_status: ValidationStatus
    failure_reasons: list[FailureReason] | None = None
    evidence_clause_ids: EvidenceClauseIds
    natural_key: str

    @model_validator(mode="after")
    def _check_conditional_fields(self) -> DuplicateRestriction:
        _require_reasons(self.validation_status, self.failure_reasons)
        released = {e.restriction_code for e in self.release_events or []}
        if not released <= set(self.restriction_codes):
            raise ValueError(
                "release_events의 restriction_code는 restriction_codes 안에 있어야 한다"
            )
        return self


# 정정 요약(3.2 P20). Python이 정정 버전 처리 끝에 만들고 Java는 읽기만 한다. 만드는 코드는 4.8


class ChangeSummaryCounts(SchemaModel):
    eligibility_changed: int = 0
    doc_added: int = 0
    doc_removed: int = 0
    doc_changed: int = 0


class ChangeEvidence(SchemaModel):
    """근거. 삭제 항목은 직전 버전 조항이라 버전 id를 같이 둔다."""

    version_id: NoticeVersionId
    clause_ids: list[ClauseId]


class ChangeItem(SchemaModel):
    item_kind: ChangeItemKind
    object_kind: str  # 4.3 객체 이름(schedule_item·rent_condition …)
    natural_key: str
    from_object_id: str | None = None
    to_object_id: str | None = None
    change: ChangeKind
    label: str
    value_shown: bool
    before: Any = None
    after: Any = None
    changed_fields: list[str] | None = None
    recheck: bool = False
    affected_rule_ids: list[RuleId] | None = None
    evidence: ChangeEvidence

    @model_validator(mode="after")
    def _check_object_ids(self) -> ChangeItem:
        _require(self.change != ChangeKind.ADDED, self.from_object_id, "ADDED가 아니면 from 필수")
        _require(self.change != ChangeKind.REMOVED, self.to_object_id, "REMOVED가 아니면 to 필수")
        return self


class ChangeSummary(SchemaModel):
    """정정 요약 1행 = 버전 쌍(직전 → 현재)."""

    change_summary_id: ChangeSummaryId
    notice_id: str
    from_version_id: NoticeVersionId
    to_version_id: NoticeVersionId
    from_rule_revision: RuleRevision
    to_rule_revision: RuleRevision
    status: ChangeSummaryStatus
    changed_clause_count: int | None = None
    counts: ChangeSummaryCounts | None = None
    items: list[ChangeItem] = []
    excluded_noise: list[dict[str, Any]] = []

    @model_validator(mode="after")
    def _check_status(self) -> ChangeSummary:
        if self.status != ChangeSummaryStatus.COMPUTED and self.items:
            raise ValueError("items는 status = COMPUTED일 때만 쓴다")
        return self

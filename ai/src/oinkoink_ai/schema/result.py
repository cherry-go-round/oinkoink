"""공고 버전 1개의 추출 결과 전체.

최상위 키는 4.3 객체 이름, 값은 그 객체 행의 배열이다(222 샘플 파일과 같은 모양).
"""

from __future__ import annotations

from pydantic import Field

from oinkoink_ai.schema.expr import SchemaModel
from oinkoink_ai.schema.models import (
    ApplyTrack,
    ChangeSummary,
    Clause,
    ConversionRule,
    DocRequirement,
    Document,
    DuplicateRestriction,
    House,
    HouseholdScope,
    LookupTable,
    NoticeAction,
    NoticeVersion,
    RecruitGroup,
    RecruitUnit,
    RentCondition,
    Rule,
    ScheduleItem,
    SelectionMethod,
    SupplyAllocation,
)


class ExtractionResult(SchemaModel):
    """공고 버전 1개의 추출 결과. 객체 사이 참조·숫자 원문 대조는 검증(227)이 한다."""

    notice_version: list[NoticeVersion] = Field(min_length=1, max_length=1)
    document: list[Document] = []
    clause: list[Clause] = []
    apply_track: list[ApplyTrack] = []
    recruit_group: list[RecruitGroup] = []
    recruit_unit: list[RecruitUnit] = []
    house: list[House] = []
    supply_allocation: list[SupplyAllocation] = []
    rule: list[Rule] = []
    selection_method: list[SelectionMethod] = []
    household_scope: list[HouseholdScope] = []
    lookup_table: list[LookupTable] = []
    rent_condition: list[RentCondition] = []
    conversion_rule: list[ConversionRule] = []
    doc_requirement: list[DocRequirement] = []
    schedule_item: list[ScheduleItem] = []
    notice_action: list[NoticeAction] = []
    duplicate_restriction: list[DuplicateRestriction] = []
    # 이 버전이 정정이면 직전 버전과의 정정 요약(3.2 P20). 최초 버전은 비운다
    change_summary: list[ChangeSummary] = []

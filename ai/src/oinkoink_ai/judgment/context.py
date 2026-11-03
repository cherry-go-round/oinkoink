"""판정 맥락: 공고 추출 결과 + 판정 요청(사람 스냅샷·신청 선택값·판정일)(설계 4절 context.py).

엔진은 DB·네트워크·시계에 닿지 않는다. 오늘 날짜는 `request.judge_date`만 쓴다.
"""

from __future__ import annotations

from collections.abc import Callable
from dataclasses import dataclass, field, replace
from datetime import date
from typing import Any

from oinkoink_ai.judgment.contract import DetailRequest
from oinkoink_ai.judgment.values import Known, Missing, Unknown, Value
from oinkoink_ai.schema import ExtractionResult
from oinkoink_ai.schema.codes import NoticeDateCertainty
from oinkoink_ai.schema.models import HouseholdScope, LookupTable, NoticeVersion, RecruitUnit

# 세대범위·한정자 안에서 본인을 세대원 칸 이름으로 읽을 때의 본인 칸(233). 나머지 칸은 이름이 같다
_SELF_FIELDS = {"owns_house": "owns_house_self"}


@dataclass(frozen=True)
class Subject:
    """값을 읽을 사람. 본인은 member_id가 None이다."""

    member_id: str | None
    relation: str
    facts: dict[str, Any]
    unknown_fields: tuple[str, ...] = ()

    def get_fact(self, name: str) -> Value:
        """칸 값. 키가 없거나 None이면 빠짐, `unknown_fields`에 있으면 모름(결정 4, D27).
        `relation`은 사실 칸이 아니라 계약의 관계 값이다(233)."""
        if name == "relation":
            return Known(self.relation)
        if self.member_id is None:
            name = _SELF_FIELDS.get(name, name)
        label = name if self.member_id is None else f"{self.member_id}.{name}"
        if name in self.unknown_fields:
            return Unknown((label,))
        value = self.facts.get(name)
        if value is None:
            return Missing((label,))
        return Known(value)


@dataclass(frozen=True)
class JudgmentContext:
    extraction: ExtractionResult
    request: DetailRequest
    # 한정자(quantify)·세대범위 구성원 조건 안에서 `member` 피연산자가 읽을 사람
    current_member: Subject | None = None
    # 모집단위별로 다시 계산할 때(-386, D20) `unit_attr` 피연산자가 읽을 모집단위
    current_unit: RecruitUnit | None = None
    # 서류 조건 안에서 `doc_state` 피연산자가 읽을 서류 결정(-385). 서류 선별 밖에서는 None
    doc_state_resolver: Callable[[str], Value] | None = field(default=None, repr=False)
    # 서류 조건 안에서 `points_selected`(받으려는 배점 항목)를 가점 결과로 읽을 때(-385, 11/03:
    # 사용자가 고르지 않고 해당 항목은 모두 받는다). None이면 요청 `points_selected`를 읽는다
    points_selected_resolver: Callable[[str], Value] | None = field(default=None, repr=False)
    _scopes: dict[str, HouseholdScope] = field(default_factory=dict, repr=False)
    _tables: dict[str, LookupTable] = field(default_factory=dict, repr=False)

    @classmethod
    def create(cls, extraction: ExtractionResult, request: DetailRequest) -> JudgmentContext:
        return cls(
            extraction=extraction,
            request=request,
            _scopes={s.household_scope_id: s for s in extraction.household_scope},
            _tables={t.lookup_table_id: t for t in extraction.lookup_table},
        )

    @property
    def notice_version(self) -> NoticeVersion:
        return self.extraction.notice_version[0]

    @property
    def judge_date(self) -> date:
        return self.request.judge_date

    @property
    def is_notice_date_confirmed(self) -> bool:
        return self.notice_version.notice_date_certainty == NoticeDateCertainty.CONFIRMED

    @property
    def self_subject(self) -> Subject:
        person = self.request.person
        return Subject(None, "SELF", person.facts, tuple(person.unknown_fields))

    def list_member_subjects(self) -> list[Subject]:
        return [
            Subject(m.member_id, m.relation, m.facts, tuple(m.unknown_fields))
            for m in self.request.person.members
        ]

    def find_scope(self, scope_id: str) -> HouseholdScope | None:
        return self._scopes.get(scope_id)

    def find_table(self, table_id: str) -> LookupTable | None:
        return self._tables.get(table_id)

    def with_member(self, member: Subject) -> JudgmentContext:
        return replace(self, current_member=member)

    def find_recruit_unit(self, recruit_unit_id: str) -> RecruitUnit | None:
        return next(
            (u for u in self.extraction.recruit_unit if u.recruit_unit_id == recruit_unit_id), None
        )

    def with_unit(self, unit: RecruitUnit | None) -> JudgmentContext:
        return replace(self, current_unit=unit)

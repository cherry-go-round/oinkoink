"""판정 맥락: 공고 추출 결과 + 판정 요청(사람 스냅샷·신청 선택값·판정일)(설계 4절 context.py).

엔진은 DB·네트워크·시계에 닿지 않는다. 오늘 날짜는 `request.judge_date`만 쓴다.
"""

from __future__ import annotations

from collections.abc import Callable
from dataclasses import dataclass, field, replace
from datetime import date
from typing import Any

from oinkoink_ai.judgment.contract import DetailRequest, NoticeAnswers, NoticeMemberAnswers
from oinkoink_ai.judgment.fact_history import apply_fact_history
from oinkoink_ai.judgment.values import (
    Known,
    Missing,
    NotApplicable,
    Unjudgeable,
    Unknown,
    Value,
    to_date,
)
from oinkoink_ai.schema import ExtractionResult
from oinkoink_ai.schema.codes import NoticeDateCertainty
from oinkoink_ai.schema.models import HouseholdScope, LookupTable, NoticeVersion, RecruitUnit

# 세대범위·한정자 안에서 본인을 세대원 칸 이름으로 읽을 때의 본인 칸(233, -414). 세대원 행 칼럼
# (-456)과 본인 표 칼럼의 이름이 다른 것만 적는다. 나머지 칸(`owns_house`·`birth_date` …)은 같다
_SELF_FIELDS = {
    "monthly_income": "applicant_monthly_income",
    "total_assets": "applicant_total_assets",
    "car_value": "applicant_car_value",
}
# 배우자는 세대원 행이 없어 본인 칸 `spouse_*`로 사람 하나를 만든다(-414 D3). 세대원 칸 이름에
# 이 앞붙이를 붙여 본인 칸을 읽는다(예: `monthly_income` → `spouse_monthly_income`)
SPOUSE_MEMBER_ID = "SPOUSE"
_SPOUSE_FIELD_PREFIX = "spouse_"
# 엔진이 읽지 못하는 칸 이름 앞붙이. 옛 이름 규칙에서 카탈로그에 대응 칸이 없는 칸이다
# (`legacy_fields.py`, -414 D1). 이 칸을 읽는 비교는 판정 불가다
UNSUPPORTED_FIELD_PREFIX = "UNSUPPORTED|"
# 카탈로그에 칸이 없는 요건의 자리표시(-639). 추출이 미등록 규칙의 조건식을 원문 모양 그대로 쓰고
# 칸이 없는 요건 자리에 둔다. 판정 불가 칸이라 `UNSUPPORTED|`와 같이 다루되, 조건식 모양을 믿을
# 근거라서 접두를 따로 둔다(`evaluate.evaluate_rule`)
NO_COLUMN_FIELD_PREFIX = "NO_COLUMN|"
UNJUDGEABLE_FIELD_PREFIXES = (UNSUPPORTED_FIELD_PREFIX, NO_COLUMN_FIELD_PREFIX)
# 온보딩 5-2 「본인 외 세대구성원 주택」. 세대 전체 답 하나다. 같은 등본 행과 배우자의 주택을
# 사람마다 다시 묻지 않게 이 답으로 정한다(-460)
HOUSEHOLD_HOUSE_FIELD = "household_member_owns_house"
_HOUSE_FIELD = "owns_house"
# 같은 등본 묶음(-456 D1·D2). 같은 등본 부모·세대원(부모 제외)은 몇 분이든 합쳐서 한 번 묻고
# 본인 칸 `co_registered_parents_*`·`co_registered_members_*`에 둔다. 같은 등본 행은 이 칸을
# 묶음 한 사람의 값으로 읽고, 합계에는 묶음을 한 번만 더한다. 따로 사는 가족은 행 칸이다
TOGETHER_FIELDS = frozenset({"monthly_income", "total_assets", "car_value", "owns_house"})
PARENTS_TOGETHER_ID = "parents-together"
MEMBERS_TOGETHER_ID = "members-together"
# 행 관계 → 묶음 id. 그 외 사람(OTHER)은 인원을 묻지 않아 묶지 않는다
_TOGETHER_GROUPS = {
    "PARENT": PARENTS_TOGETHER_ID,
    "GRANDPARENT": MEMBERS_TOGETHER_ID,
    "SPOUSE_PARENT_OR_GRANDPARENT": MEMBERS_TOGETHER_ID,
    "GRANDCHILD": MEMBERS_TOGETHER_ID,
}
# 묶음 id → (묶음 관계, 본인 칸 앞붙이)
_TOGETHER_SUBJECTS = {
    PARENTS_TOGETHER_ID: ("PARENT", "co_registered_parents_"),
    MEMBERS_TOGETHER_ID: ("HOUSEHOLD_MEMBER", "co_registered_members_"),
}
# 태아 행. 아직 태어나지 않아 묻지 않는다(-416). 같은 세대 여부도 온보딩이 묻지 않고(카탈로그
# `NOT_AFTER_TODAY`), 공고는 「세대구성원의 태아」를 세대구성원으로 본다(653)
_FETUS_FACTS = {
    "owns_house": False,
    "monthly_income": 0,
    "total_assets": 0,
    "car_value": 0,
    "is_resident_together": True,
}


def _find_together_group(member: Any) -> str | None:
    """이 행이 드는 같은 등본 묶음 id. 같은 등본 「예」인 행만 묶는다(D2)."""
    if member.facts.get("is_resident_together") is not True:
        return None
    return _TOGETHER_GROUPS.get(member.relation)


def apply_notice_answers(request: DetailRequest) -> DetailRequest:
    """이 공고의 공고 전용 답(`notice_answers`, -392 D3)을 사람 스냅샷 위에 덮은 요청.

    같은 칸이면 공고 답이 앞선다. 답한 칸은 프로필의 모름·해당 없음에서 빼고, 공고에서 모름·해당
    없음이면 프로필 값을 뺀다. 시점별 값(`fact_history`)에서도 그 칸을 빼서 어느 기준일이든 공고
    답을 읽는다(-624). 세대원(자녀) 답은 같은 `member_id`에 덮고, 요청에 없는 세대원 답은
    버린다. 답이 없으면 요청을 그대로 돌려준다.
    """
    answers = request.notice_answers
    if answers == NoticeAnswers():
        return request
    person = request.person
    facts, unknown, not_applicable = _overlay(
        person.facts, person.unknown_fields, person.not_applicable_fields, answers
    )
    by_member = {m.member_id: m for m in answers.members}
    members = []
    for member in person.members:
        found = by_member.get(member.member_id)
        if found is None:
            members.append(member)
            continue
        m_facts, m_unknown, m_not_applicable = _overlay(
            member.facts, member.unknown_fields, member.not_applicable_fields, found
        )
        members.append(
            member.model_copy(
                update={
                    "facts": m_facts,
                    "unknown_fields": m_unknown,
                    "not_applicable_fields": m_not_applicable,
                }
            )
        )
    answered = (
        {k for k, v in answers.facts.items() if v is not None}
        | set(answers.unknown_fields)
        | set(answers.not_applicable_fields)
    )
    new_person = person.model_copy(
        update={
            "facts": facts,
            "unknown_fields": unknown,
            "not_applicable_fields": not_applicable,
            "members": members,
            "fact_history": {k: v for k, v in person.fact_history.items() if k not in answered},
        }
    )
    return request.model_copy(update={"person": new_person})


def _overlay(
    facts: dict[str, Any],
    unknown: list[str],
    not_applicable: list[str],
    answers: NoticeAnswers | NoticeMemberAnswers,
) -> tuple[dict[str, Any], list[str], list[str]]:
    out = dict(facts)
    unknown_out = list(unknown)
    na_out = list(not_applicable)
    for key, value in answers.facts.items():
        if value is None:
            continue
        out[key] = value
        unknown_out = [k for k in unknown_out if k != key]
        na_out = [k for k in na_out if k != key]
    for key in answers.unknown_fields:
        out.pop(key, None)
        na_out = [k for k in na_out if k != key]
        unknown_out.append(key)
    for key in answers.not_applicable_fields:
        out.pop(key, None)
        unknown_out = [k for k in unknown_out if k != key]
        na_out.append(key)
    return out, list(dict.fromkeys(unknown_out)), list(dict.fromkeys(na_out))


@dataclass(frozen=True)
class Subject:
    """값을 읽을 사람. 본인은 member_id가 None이다. 배우자처럼 본인 칸을 빌려 읽는 사람은
    `field_prefix`가 있고, 칸 이름표도 본인 칸 이름이다(-414 D3)."""

    member_id: str | None
    relation: str
    facts: dict[str, Any]
    unknown_fields: tuple[str, ...] = ()
    not_applicable_fields: tuple[str, ...] = ()
    field_prefix: str | None = None
    # 이 사람의 주택 답이 없을 때 쓰는 5-2 답(-460). None이면 사람별로 묻는다
    house_fallback: Value | None = None
    # 같은 등본 묶음(-456). 이 행의 소득·자산·자동차·주택 답이 없으면 묶음 값을 읽는다
    together: Subject | None = None
    together_size: int = 0  # 묶음에 든 행 수
    # 세대범위가 묶음 행 중 일부만 넣었는지. 묶음 값을 나눌 수 없어 판정 불가다
    together_partial: bool = False

    def reads_together(self, name: str) -> bool:
        """이 칸을 묶음 값으로 읽는지. 행에 값·상태가 있으면 행이 먼저다."""
        if self.together is None or name not in TOGETHER_FIELDS:
            return False
        answered = (
            self.facts.get(name) is not None
            or name in self.unknown_fields
            or name in self.not_applicable_fields
        )
        return not answered

    def read_together_total(self, name: str) -> Value:
        """합계(`agg`)에 더할 묶음 값. 묶음마다 한 번만 부른다."""
        assert self.together is not None
        value = self.together.get_fact(name)
        if self.together_partial and not _is_empty_value(value):
            return Unjudgeable("UNSUPPORTED")
        return value

    def get_fact(self, name: str) -> Value:
        """칸 값. 키가 없거나 None이면 빠짐, `unknown_fields`에 있으면 모름(결정 4, D27),
        `not_applicable_fields`에 있으면 해당 없음(-414 D5). `relation`은 사실 칸이 아니라
        계약의 관계 값이다(233)."""
        if name == "relation":
            return Known(self.relation)
        if name.startswith(UNJUDGEABLE_FIELD_PREFIXES):
            return Unjudgeable("UNSUPPORTED")
        if self.reads_together(name):
            return self._read_together_person(name)
        fallback = self.house_fallback if name == _HOUSE_FIELD else None
        if self.field_prefix is not None:
            name = self.field_prefix + name
            label = name
        elif self.member_id is None:
            name = _SELF_FIELDS.get(name, name)
            label = name
        else:
            label = f"{self.member_id}.{name}"
        if name in self.unknown_fields:
            return Unknown((label,))
        if name in self.not_applicable_fields:
            return NotApplicable((label,))
        value = self.facts.get(name)
        if value is not None:
            return Known(value)
        return fallback if fallback is not None else Missing((label,))

    def _read_together_person(self, name: str) -> Value:
        """한정자 등에서 이 사람 한 명의 값. 주택은 「묶음 중 가진 분 있음」이라 전원·하나라도에
        그대로 쓴다. 금액은 여러 사람의 합이라 한 사람 값이 아니므로, 0·해당 없음(모두 없음)이
        아니면 판정 불가다. 빠짐·모름은 그대로 두어 묶음 칸을 묻는다."""
        assert self.together is not None
        value = self.together.get_fact(name)
        if not isinstance(value, Known) or _is_empty_value(value):
            return value
        if self.together_partial:
            return Unjudgeable("UNSUPPORTED")
        if name != _HOUSE_FIELD and self.together_size > 1:
            return Unjudgeable("UNSUPPORTED")
        return value


def _is_empty_value(value: Value) -> bool:
    """묶음 값이 「모두 없음」(주택 없음·0원·해당 없음)이라 일부 사람에게도 그대로 맞는지."""
    if isinstance(value, NotApplicable):
        return True
    if not isinstance(value, Known):
        return False
    return value.value is False or (type(value.value) is int and value.value == 0)


@dataclass(frozen=True)
class JudgmentContext:
    extraction: ExtractionResult
    request: DetailRequest
    # 한정자(quantify)·세대범위 구성원 조건 안에서 `member` 피연산자가 읽을 사람
    current_member: Subject | None = None
    # 모집단위별로 다시 계산할 때(-386, D20) `unit_attr` 피연산자가 읽을 모집단위
    current_unit: RecruitUnit | None = None
    # 공급 배정(모집단위 × 주택형)마다 다시 계산할 때(667) `unit_attr: "house_type"`이 읽을 주택형
    current_house_type: str | None = None
    # 서류 조건 안에서 `doc_state` 피연산자가 읽을 서류 결정(-385). 서류 선별 밖에서는 None
    doc_state_resolver: Callable[[str], Value] | None = field(default=None, repr=False)
    # 서류 조건 안에서 `points_selected`(받으려는 배점 항목)를 가점 결과로 읽을 때(-385, 11/03:
    # 사용자가 고르지 않고 해당 항목은 모두 받는다). None이면 요청 `points_selected`를 읽는다
    points_selected_resolver: Callable[[str], Value] | None = field(default=None, repr=False)
    # 사람 값을 고른 날(-624). 규칙 안은 그 규칙의 기준일, 규칙 밖은 공고일이다(`with_fact_date`)
    fact_date: date | None = None
    _scopes: dict[str, HouseholdScope] = field(default_factory=dict, repr=False)
    _tables: dict[str, LookupTable] = field(default_factory=dict, repr=False)
    # 날짜별로 고른 요청. 규칙마다 다시 만들지 않게 같은 판정의 맥락끼리 나눠 쓴다
    _requests_by_fact_date: dict[date, DetailRequest] = field(default_factory=dict, repr=False)

    @classmethod
    def create(cls, extraction: ExtractionResult, request: DetailRequest) -> JudgmentContext:
        """판정 맥락. 사람 값은 공고일로 고른 채 시작한다(-624, 규칙 밖에서 읽는 값)."""
        ctx = cls(
            extraction=extraction,
            request=request,
            _scopes={s.household_scope_id: s for s in extraction.household_scope},
            _tables={t.lookup_table_id: t for t in extraction.lookup_table},
        )
        return ctx.with_fact_date(ctx.notice_version.notice_date)

    def with_fact_date(self, day: date) -> JudgmentContext:
        """사람 값을 `day`의 시점별 값으로 고른 맥락(-624). 사람 값은 모두 `request.person`에서
        읽으므로(본인·배우자·같은 등본 묶음·5-2·계산 칼럼) 요청의 사람만 바꾼다. 시점별 값은
        그대로 두어 다른 날로 다시 고를 수 있다. 이력이 없으면 요청을 그대로 둔다."""
        if day == self.fact_date:
            return self
        if not self.request.person.fact_history:
            return replace(self, fact_date=day)
        request = self._requests_by_fact_date.get(day)
        if request is None:
            person = apply_fact_history(self.request.person, day)
            request = self.request.model_copy(update={"person": person})
            self._requests_by_fact_date[day] = request
        return replace(self, request=request, fact_date=day)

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
        return Subject(
            None,
            "SELF",
            person.facts,
            tuple(person.unknown_fields),
            tuple(person.not_applicable_fields),
        )

    def list_member_subjects(self) -> list[Subject]:
        """세대원 행 사람들 + 배우자(-414 D3). 요청에 SPOUSE 세대원이 이미 있으면 그대로 쓴다.

        같은 등본 행의 주택은 5-2 답으로 정한다(-460). 따로 사는 가족은 사람별로 묻는다.
        """
        house = self.read_household_house()
        members = self.request.person.members
        groups = [_find_together_group(m) for m in members]
        sizes = {g: groups.count(g) for g in groups if g is not None}
        subjects = [
            Subject(
                m.member_id,
                m.relation,
                self._read_member_facts(m.relation, m.facts),
                tuple(m.unknown_fields),
                tuple(m.not_applicable_fields),
                house_fallback=house if m.facts.get("is_resident_together") is True else None,
                together=self._build_together_subject(group, house) if group else None,
                together_size=sizes.get(group, 0) if group else 0,
            )
            for m, group in zip(members, groups, strict=True)
        ]
        spouse = self._find_spouse_subject()
        if spouse is not None and all(s.relation != "SPOUSE" for s in subjects):
            subjects.append(spouse)
        return subjects

    def _build_together_subject(self, member_id: str, house: Value | None) -> Subject:
        """같은 등본 묶음 한 사람. 칸은 본인 칸 `co_registered_*`이고 주택은 5-2로 채운다(-460)."""
        group_relation, prefix = _TOGETHER_SUBJECTS[member_id]
        person = self.request.person
        return Subject(
            member_id,
            group_relation,
            person.facts,
            tuple(person.unknown_fields),
            tuple(person.not_applicable_fields),
            field_prefix=prefix,
            house_fallback=house,
        )

    def _read_member_facts(self, relation: str, facts: dict[str, Any]) -> dict[str, Any]:
        """자녀 행의 `is_fetus`는 출생일로 계산한다(-416). 요청에 값이 있으면 그 값이 먼저다."""
        born = to_date(facts.get("birth_date")) if relation == "CHILD" else None
        if born is None:
            return facts
        is_fetus = born > self.judge_date
        return {"is_fetus": is_fetus, **(_FETUS_FACTS if is_fetus else {}), **facts}

    def read_household_house(self) -> Value | None:
        """5-2 답을 주택 칸 값으로. 「아니요」면 없음, 모름·미입력이면 그 상태이고 빠진 칸은 5-2다.
        「예」는 누가 가졌는지 모르고 해당 없음은 채울 사람이 없어 None(사람별로 묻는다)."""
        person = self.request.person
        if HOUSEHOLD_HOUSE_FIELD in person.unknown_fields:
            return Unknown((HOUSEHOLD_HOUSE_FIELD,))
        if HOUSEHOLD_HOUSE_FIELD in person.not_applicable_fields:
            return None
        value = person.facts.get(HOUSEHOLD_HOUSE_FIELD)
        if value is None:
            return Missing((HOUSEHOLD_HOUSE_FIELD,))
        return Known(False) if value is False else None

    def _find_spouse_subject(self) -> Subject | None:
        """본인이 기혼·예비혼(`is_married_or_engaged` = true)일 때만 배우자를 만든다. 칸은 본인의
        `spouse_*` 칸이다. 혼인 여부가 빠졌거나 모르면 만들지 않는다."""
        person = self.request.person
        if person.facts.get("is_married_or_engaged") is not True:
            return None
        return Subject(
            SPOUSE_MEMBER_ID,
            "SPOUSE",
            person.facts,
            tuple(person.unknown_fields),
            tuple(person.not_applicable_fields),
            field_prefix=_SPOUSE_FIELD_PREFIX,
            house_fallback=self.read_household_house(),
        )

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

    def with_house_type(self, house_type: str | None) -> JudgmentContext:
        return replace(self, current_house_type=house_type)

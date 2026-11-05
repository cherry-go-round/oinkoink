"""컬럼 카탈로그 파일(`column_catalog.json`)의 모양.

기준: 노션 「컬럼 카탈로그 상세 정리본」 2026-11-04 확정본(온보딩 8단계 최종안 v2, 200개).
칼럼 이름·응답 상태·저장 위치는 B1 결정(`backend/docs/profile-storage-b1.md`)과 같다.
"""

from __future__ import annotations

from enum import StrEnum
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field


class CatalogModel(BaseModel):
    """카탈로그 모델 공통 바탕. 모르는 칸은 거절하고, 별칭(JSON 키)으로 읽고 쓴다."""

    model_config = ConfigDict(
        extra="forbid",
        frozen=True,
        validate_by_name=True,
        validate_by_alias=True,
        serialize_by_alias=True,
    )


class Category(StrEnum):
    """확정본 분류. 분류마다 들어갈 수 있는 절이 정해져 있다(`checks.SECTIONS_BY_CATEGORY`)."""

    ONBOARDING = "ONBOARDING"  # 1 온보딩
    ON_DEMAND = "ON_DEMAND"  # 2-1·2-2·2-3 필요할 때 추가로 받는 공통 정보
    # 2-4 원문·범위 검토 후 확정할 후보. 묻지 않지만 -281 DB 칼럼이 있어 저장 위치는 둔다(1.0.2)
    REVIEW_CANDIDATE = "REVIEW_CANDIDATE"
    NOTICE_SPECIFIC = "NOTICE_SPECIFIC"  # 3 공고에만 적용되는 판정 정보
    DISQUALIFICATION = "DISQUALIFICATION"  # 4 직접 확인 안내 결격 조건
    DERIVED = "DERIVED"  # 5-1 다른 정보로 계산
    WORKPLACE_DERIVED = "WORKPLACE_DERIVED"  # 5-2 공통 근무지 정보로 계산
    PROCEDURE = "PROCEDURE"  # 5-3 절차·유의사항 안내
    COMPANY = "COMPANY"  # 5-4 개인 자동 판정에서 제외할 기업 신청 정보


class AutoJudgment(StrEnum):
    """자동 판정에 넣는지. 분류에서 정해진다(`CatalogColumn.auto_judgment`)."""

    INCLUDED = "INCLUDED"
    EXCLUDED = "EXCLUDED"
    REVIEWING = "REVIEWING"


AUTO_JUDGMENT_BY_CATEGORY: dict[Category, AutoJudgment] = {
    Category.ONBOARDING: AutoJudgment.INCLUDED,
    Category.ON_DEMAND: AutoJudgment.INCLUDED,
    Category.NOTICE_SPECIFIC: AutoJudgment.INCLUDED,
    Category.DERIVED: AutoJudgment.INCLUDED,
    Category.WORKPLACE_DERIVED: AutoJudgment.INCLUDED,
    Category.REVIEW_CANDIDATE: AutoJudgment.REVIEWING,
    Category.DISQUALIFICATION: AutoJudgment.EXCLUDED,
    Category.PROCEDURE: AutoJudgment.EXCLUDED,
    Category.COMPANY: AutoJudgment.EXCLUDED,
}


class Subject(StrEnum):
    """정보 대상. 확정본에 칼럼별 값이 없어 이름 규칙으로 채웠다(README 「정보 대상」)."""

    SELF = "SELF"
    SPOUSE = "SPOUSE"
    PARENT = "PARENT"
    CHILD = "CHILD"
    HOUSEHOLD_MEMBER = "HOUSEHOLD_MEMBER"


class ValueType(StrEnum):
    DATE = "DATE"
    BOOL = "BOOL"
    LONG = "LONG"
    INT = "INT"
    DECIMAL = "DECIMAL"  # 소수(`rent_to_income_ratio`, DB numeric(9,4))
    STRING = "STRING"
    ENUM = "ENUM"  # 코드 하나
    ENUM_LIST = "ENUM_LIST"  # 코드 여러 개(확정본 `ENUM[]`)
    MAP = "MAP"  # 확정본 `MAP<관계, INT>`
    LIST = "LIST"  # 사람 목록(`children[]`, `household_members`)


class ValueUnit(StrEnum):
    KRW = "KRW"
    COUNT = "COUNT"
    PERSONS = "PERSONS"
    MONTHS = "MONTHS"


class ValueSpec(CatalogModel):
    type: ValueType
    unit: ValueUnit | None = None
    options: tuple[str, ...] | None = None  # ENUM·ENUM_LIST 코드(대문자 SNAKE_CASE)
    # 코드 → 화면 문구. 키는 options와 같은 순서다. 온보딩 3개는 문구가 FE에 있어 비어 있다
    option_labels: dict[str, str] | None = None
    map_keys: tuple[str, ...] | None = None  # MAP 키
    # LIST 항목 하나의 칸 → 타입(공고 전용 기간 목록 등, -454).
    # 사람 목록은 사람 행 칼럼이라 두지 않는다
    item_fields: dict[str, ValueType] | None = None


class StorageTable(StrEnum):
    """B1 프로필 표와 공고 전용 답 표(기존)."""

    MEMBER_PROFILE_BASIC = "member_profile_basic"
    MEMBER_PROFILE_EXTRA = "member_profile_extra"
    MEMBER_PROFILE_CHECKLIST = "member_profile_checklist"
    MEMBER_HOUSEHOLD_PERSON = "member_household_person"
    NOTICE_SPECIFIC_RESPONSE = "notice_specific_response"


class PersonType(StrEnum):
    """`member_household_person.person_type`(B1 SINGLE_TABLE 구분 칼럼)."""

    CHILD = "CHILD"
    MEMBER = "MEMBER"


class Storage(CatalogModel):
    """저장 위치. 칼럼 이름 = 카탈로그 key가 원칙이고, 예외는 `checks`가 검사한다.

    - `column`이 없고 `person_type`만 있으면 사람 행 자체(`children[]`, `household_members`)
    - `map_columns`는 MAP 키 → 정수 칼럼(`co_registered_counts`)
    - 공고 전용 답은 `notice_specific_response.answers_json` 안 키라 `column`이 없다
    """

    table: StorageTable
    column: str | None = None
    person_type: PersonType | None = None
    map_columns: dict[str, str] | None = None


class Question(CatalogModel):
    number: str  # 확정본 질문 번호(예: 3-1-3)
    label: str


class Skip(StrEnum):
    """「잘 모르겠어요, 넘어갈게요」 링크."""

    ALLOWED = "ALLOWED"
    NOT_ALLOWED = "NOT_ALLOWED"
    PER_FIELD = "PER_FIELD"  # 8-1-1 칸별로 비우기. 비운 칸만 UNKNOWN


class AnswerState(StrEnum):
    """응답 상태 4종(확정본 「공통: 응답 상태」)."""

    ANSWERED = "ANSWERED"
    NOT_APPLICABLE = "NOT_APPLICABLE"
    UNKNOWN = "UNKNOWN"
    NOT_ANSWERED = "NOT_ANSWERED"


class ConditionOp(StrEnum):
    EQ = "EQ"
    GT = "GT"  # 숫자가 값보다 큼(6-1 소득 있음 = 월소득 > 0, -454)
    CONTAINS_ANY = "CONTAINS_ANY"  # 목록 칼럼에 값 중 하나라도 있음
    NOT_AFTER_TODAY = "NOT_AFTER_TODAY"  # 날짜가 오늘이거나 그 전(출생한 자녀)
    # 지역 칼럼이 판정 중인 공고의 지역과 같음. value는 SIDO·SIGUNGU(비교 단계, -454).
    # 거르는 구현은 -309
    EQ_NOTICE_REGION = "EQ_NOTICE_REGION"


type ConditionValue = bool | int | str | tuple[str, ...]


class Comparison(CatalogModel):
    column: str
    op: ConditionOp
    value: ConditionValue | None = None


class AllOf(CatalogModel):
    all_of: tuple[Condition, ...] = Field(alias="all", min_length=2)


class AnyOf(CatalogModel):
    any_of: tuple[Condition, ...] = Field(alias="any", min_length=2)


type Condition = Comparison | AllOf | AnyOf


class SpecialAnswer(CatalogModel):
    """값·상태가 정해진 답(예: 6-1 「소득 없음」 = 0 ANSWERED)."""

    label: str
    value: ConditionValue | None = None
    state: AnswerState
    sets_states: dict[str, AnswerState] | None = None  # 이 답을 고르면 다른 칼럼 상태도 정해짐


class Derivation(CatalogModel):
    inputs: tuple[str, ...] = Field(min_length=1)
    formula: str  # 확정본 문구 그대로. 계산 구현은 S15P31A303-416


class CatalogColumn(CatalogModel):
    key: str
    name: str | None = None
    category: Category
    section: str
    group: str | None = None
    subject: Subject | None = None
    value: ValueSpec | None = None
    storage: Storage | None = None
    question: Question | None = None
    skip: Skip | None = None
    shown_when: Condition | None = None
    special_answers: tuple[SpecialAnswer, ...] = ()
    as_of_date: bool = False  # 소득·자산 입력일 칼럼(`{key}_as_of`)
    derived_from: Derivation | None = None
    guide_text: str | None = None  # 결격 직접 확인 안내 고정 문구
    note: str | None = None
    unconfirmed: tuple[str, ...] = ()  # 확정본에 없어 제안값으로 채운 속성 이름

    @property
    def auto_judgment(self) -> AutoJudgment:
        return AUTO_JUDGMENT_BY_CATEGORY[self.category]


class InputType(StrEnum):
    """추가 질문 입력 형식(명세 A22 `inputType`). 칼럼 타입 대응은 `checks.INPUT_VALUE_TYPES`."""

    DATE = "DATE"
    NUMBER = "NUMBER"
    YES_NO = "YES_NO"
    SINGLE_CHOICE = "SINGLE_CHOICE"
    MULTI_CHOICE = "MULTI_CHOICE"
    REGION = "REGION"  # 시·도 뒤 시·군·구. 칸마다 지역 이름 문자열
    LIST = "LIST"  # 사람·기간 카드 목록
    AMOUNT = "AMOUNT"  # 원 단위 금액


class QuestionTarget(StrEnum):
    """질문 대상(명세 A22 `target`). 칼럼이 있으면 칼럼 `subject`와 같다. HOUSEHOLD는 세대 전체."""

    SELF = "SELF"
    SPOUSE = "SPOUSE"
    PARENT = "PARENT"
    CHILD = "CHILD"
    HOUSEHOLD_MEMBER = "HOUSEHOLD_MEMBER"
    HOUSEHOLD = "HOUSEHOLD"


class SaveScope(StrEnum):
    PROFILE = "PROFILE"  # 프로필·세대원에 저장해 다른 공고에서 다시 쓴다
    NOTICE_ONLY = "NOTICE_ONLY"  # 그 공고 버전에만 쓴다(공고 전용 칼럼)


class RegionLevel(StrEnum):
    SIDO = "SIDO"
    SIGUNGU = "SIGUNGU"


class QuickValue(CatalogModel):
    """칸 아래 빠른 값 칩(예: 「소득 없음」 = 0)."""

    label: str
    value: int


class QuestionField(CatalogModel):
    """질문 시트의 입력 칸 하나(명세 A22 `fields[]`). 선택지는 칼럼 `value.options`를 쓴다."""

    key: str | None = None  # 칼럼 key. 칼럼 대기 질문(Q22)은 없다
    label: str | None = None
    unit: str | None = None  # 화면 단위(원·회·개월·일·순위)
    placeholder: str | None = None
    region_level: RegionLevel | None = None
    quick_values: tuple[QuickValue, ...] = ()


class QuestionGate(CatalogModel):
    """선행 질문: 이 답이면 뒤 질문을 연다(명세 「선행 질문」)."""

    opens_on: tuple[bool | str, ...] = Field(min_length=1)  # 예/아니오면 true, 선택이면 코드
    dependents: tuple[str, ...] = Field(min_length=1)  # 뒤 질문 코드


class QuestionTogether(CatalogModel):
    """같은 등본 묶음 질문(-456). 같은 등본 부모·세대원은 몇 분이든 합쳐서 한 번 묻고 본인 표의
    묶음 칼럼에 저장한다. 따로 사는 가족은 `field_keys`(세대원 행 칼럼)로 한 분씩 묻는다.

    - `subject_id`는 A22 `subjects[].subjectId`이고 질문 ID는 `{코드}:{subject_id}`다
    - 칼럼 없는 선행(…p)은 `field_keys`가 비어 있다
    """

    subject_id: Literal["parents-together", "members-together"]
    field_keys: tuple[str, ...] = ()


class CatalogQuestion(CatalogModel):
    """추가 질문 하나(-454). Figma 프레임 코드가 질문 코드다.

    사람별 질문은 API에서 `{코드}:{memberId}`로 조립한다.

    - `field_keys`가 비어 있으면 칼럼 없는 선행 질문(…p, 저장하지 않음)이거나
      칼럼 대기 질문(`pending`)이다
    - 제목·이유의 `{공고 시·군}` 같은 자리는 BE가 실제 값으로 바꾼다(`checks.PLACEHOLDERS`)
    """

    code: str
    field_keys: tuple[str, ...] = ()
    label: str
    title: str
    separate_title: str | None = None  # 따로 사는 가족에게 한 분씩 물을 때의 제목(Q22)
    reason: str
    term_help: str | None = None
    target: QuestionTarget
    save_scope: SaveScope
    allow_unknown: bool
    check_guide: str | None = None  # 「어디서 확인하나요?」
    input_type: InputType
    fields: tuple[QuestionField, ...] = ()  # 비어 있으면 field_keys마다 기본 칸
    # 같은 등본 묶음으로 물을 때의 칼럼(Q22). 칸 속성(단위·빠른 값)은 `fields`를 같이 쓴다
    together: QuestionTogether | None = None
    pending_field: QuestionField | None = None  # 칼럼 대기 질문의 칸 속성(단위·빠른 값)
    shown_when: Condition | None = None
    gate: QuestionGate | None = None
    gate_of: str | None = None  # 이 질문을 여는 선행 질문 코드
    pending: str | None = None  # 칼럼이 아직 없어 내리지 않는 질문. 칼럼을 만들 티켓


class ColumnCatalog(CatalogModel):
    catalog_version: str
    source: str
    columns: tuple[CatalogColumn, ...]
    questions: tuple[CatalogQuestion, ...] = ()

    def get_column(self, key: str) -> CatalogColumn:
        """key로 칼럼 하나. 없으면 KeyError."""
        for column in self.columns:
            if column.key == key:
                return column
        raise KeyError(key)

    def list_columns(self, category: Category | None = None) -> list[CatalogColumn]:
        return [c for c in self.columns if category is None or c.category == category]

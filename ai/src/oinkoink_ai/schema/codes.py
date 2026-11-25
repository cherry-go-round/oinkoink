"""코드값 목록. 스키마 ver1.5 4.2 값 목록과 4.3 표 안의 작은 목록이다(3.2 P20·P26·P28 포함).

코드값은 대문자 SNAKE_CASE다(SYS 확인 #61). 화면 표기는 명세 4.2를 본다.
"""

from enum import StrEnum


class Agency(StrEnum):
    LH = "LH"
    SH = "SH"
    GH = "GH"


class SupplyFrame(StrEnum):
    COMPLEX = "COMPLEX"
    UNIT = "UNIT"
    SEARCH = "SEARCH"
    UNCLASSIFIED = "UNCLASSIFIED"


class LegalType(StrEnum):
    PERMANENT = "PERMANENT"
    NATIONAL = "NATIONAL"
    HAPPY = "HAPPY"
    INTEGRATED = "INTEGRATED"
    LONG_JEONSE = "LONG_JEONSE"
    SALE_CONVERSION = "SALE_CONVERSION"
    PURCHASE = "PURCHASE"
    JEONSE_LEASE = "JEONSE_LEASE"
    PUBLIC_SUPPORTED_PRIVATE = "PUBLIC_SUPPORTED_PRIVATE"
    LOCAL_PROGRAM = "LOCAL_PROGRAM"
    LEGACY_PUBLIC = "LEGACY_PUBLIC"
    UNMAPPED = "UNMAPPED"


class HouseFixing(StrEnum):
    AT_NOTICE = "AT_NOTICE"
    AFTER_RANK = "AFTER_RANK"
    USER_SEARCH = "USER_SEARCH"


class NoticeDateCertainty(StrEnum):
    CONFIRMED = "CONFIRMED"
    NEEDS_REVIEW = "NEEDS_REVIEW"


class CollectStatus(StrEnum):
    COMPLETE = "COMPLETE"
    ATTACHMENT_MISSING = "ATTACHMENT_MISSING"
    DETAIL_FAILED = "DETAIL_FAILED"


class ProcessingStatus(StrEnum):
    COMPLETE = "COMPLETE"
    PARTIALLY_UNRESOLVED = "PARTIALLY_UNRESOLVED"
    FAILED = "FAILED"


class ProcessingFailureDetail(StrEnum):
    ENCRYPTED_PDF = "ENCRYPTED_PDF"
    CONVERSION_FAILED = "CONVERSION_FAILED"
    PARSE_FAILED = "PARSE_FAILED"
    EXTRACT_FAILED = "EXTRACT_FAILED"


class PostStatus(StrEnum):
    ACTIVE = "ACTIVE"
    SUPERSEDED = "SUPERSEDED"
    CANCELLED = "CANCELLED"


class GroupingBasis(StrEnum):
    SOURCE_LINK = "SOURCE_LINK"
    TITLE_KEYWORD = "TITLE_KEYWORD"
    SAME_POST = "SAME_POST"
    NONE = "NONE"


class SchedulePattern(StrEnum):
    DOCS_FIRST = "DOCS_FIRST"
    WIN_FIRST = "WIN_FIRST"
    DOCS_AT_APPLY = "DOCS_AT_APPLY"


class DocTableStatus(StrEnum):
    PRESENT = "PRESENT"
    ABSENT = "ABSENT"
    EXTRACT_FAILED = "EXTRACT_FAILED"


class DocumentKind(StrEnum):
    NOTICE = "NOTICE"
    APPENDIX = "APPENDIX"
    QNA = "QNA"
    CHANGE_NOTE = "CHANGE_NOTE"
    HOUSE_LIST = "HOUSE_LIST"
    FORM = "FORM"
    OTHER = "OTHER"


class FileFormat(StrEnum):
    PDF = "PDF"
    HWP = "HWP"
    HWPX = "HWPX"
    XLS = "XLS"
    XLSX = "XLSX"
    ZIP = "ZIP"
    OTHER = "OTHER"


class CollectAttemptResult(StrEnum):
    SUCCESS = "SUCCESS"
    FAILED = "FAILED"
    LABEL_MISMATCH = "LABEL_MISMATCH"


class LocatorKind(StrEnum):
    PDF_BLOCK = "PDF_BLOCK"
    PDF_TABLE_ROW = "PDF_TABLE_ROW"
    SHEET_ROW = "SHEET_ROW"


class RowCoordSource(StrEnum):
    """표 행 조항의 좌표 출처(3.2 P26). WORDS = 단어 좌표로 맞춘 행, TABLE = 표 상자 + 행 번호."""

    WORDS = "WORDS"
    TABLE = "TABLE"


class ClauseKind(StrEnum):
    CONDITION = "CONDITION"
    DATA = "DATA"
    GUIDE = "GUIDE"


class ApplicantType(StrEnum):
    YOUTH = "YOUTH"
    STUDENT = "STUDENT"
    JOB_SEEKER = "JOB_SEEKER"
    NEWLYWED = "NEWLYWED"
    SINGLE_PARENT = "SINGLE_PARENT"
    ELDERLY = "ELDERLY"
    GENERAL = "GENERAL"
    OTHER = "OTHER"


class SupplyClass(StrEnum):
    PRIORITY = "PRIORITY"
    GENERAL = "GENERAL"
    VULNERABLE = "VULNERABLE"
    OTHER = "OTHER"


class ApplyUnit(StrEnum):
    HOUSE_TYPE = "HOUSE_TYPE"
    RECRUIT_UNIT = "RECRUIT_UNIT"
    HOUSE = "HOUSE"
    NONE = "NONE"


class RecruitUnitKind(StrEnum):
    COMPLEX = "COMPLEX"
    HOUSE_GROUP = "HOUSE_GROUP"
    REGION = "REGION"


class RuleStage(StrEnum):
    """규칙의 stage."""

    APPLY = "APPLY"
    VERIFY = "VERIFY"
    SELECT = "SELECT"
    CONTRACT = "CONTRACT"
    MOVE_IN = "MOVE_IN"
    SEARCH = "SEARCH"
    RENEW = "RENEW"
    SALE_CONVERSION = "SALE_CONVERSION"


class DocStage(StrEnum):
    """서류요건의 doc_stage."""

    APPLY = "APPLY"
    REVIEW = "REVIEW"
    CONTRACT = "CONTRACT"
    AFTER_HOUSING = "AFTER_HOUSING"


class AcquireType(StrEnum):
    NOTICE_FORM = "NOTICE_FORM"
    POST_FORM = "POST_FORM"
    EXTERNAL_ISSUE = "EXTERNAL_ISSUE"
    MYMY = "MYMY"
    ONLINE_SIGN = "ONLINE_SIGN"
    SELF = "SELF"


class IssueAnchor(StrEnum):
    NOTICE_DATE = "NOTICE_DATE"
    APPLY_DATE = "APPLY_DATE"
    SUBMIT_DATE = "SUBMIT_DATE"


class ScopeUnitKind(StrEnum):
    RANK = "RANK"
    TIER = "TIER"
    OTHER = "OTHER"


class EffectKind(StrEnum):
    ELIGIBLE = "ELIGIBLE"
    CANNOT_APPLY = "CANNOT_APPLY"
    VOID = "VOID"
    ASSIGN_RANK = "ASSIGN_RANK"
    ADD_POINTS = "ADD_POINTS"
    SUBTRACT_POINTS = "SUBTRACT_POINTS"
    NOT_SELECTABLE = "NOT_SELECTABLE"
    OTHER = "OTHER"


class Grade(StrEnum):
    REQUIRED = "REQUIRED"
    AUXILIARY = "AUXILIARY"


class JudgmentMethod(StrEnum):
    """규칙·서류요건의 method(판정방식)."""

    ENGINE = "ENGINE"
    SELF_CHECK = "SELF_CHECK"
    UNSUPPORTED = "UNSUPPORTED"


class SelfCheckAnswerType(StrEnum):
    YES_NO = "YES_NO"
    CHOICE = "CHOICE"


class Certainty(StrEnum):
    CONFIRMED = "CONFIRMED"
    NEEDS_REVIEW = "NEEDS_REVIEW"


class FactSource(StrEnum):
    USER_INPUT = "USER_INPUT"
    PUBLIC_RECORD = "PUBLIC_RECORD"


class ValidationStatus(StrEnum):
    PASSED = "PASSED"
    UNRESOLVED = "UNRESOLVED"


class FailureReason(StrEnum):
    """검증 실패 사유. CLAUSE_CONFLICT는 판정 결과 사유라 여기에 없다(결정 63)."""

    SCHEMA_INVALID = "SCHEMA_INVALID"
    NO_EVIDENCE = "NO_EVIDENCE"
    REF_UNRESOLVED = "REF_UNRESOLVED"
    UNSUPPORTED = "UNSUPPORTED"
    EXTERNAL_DEPENDENCY = "EXTERNAL_DEPENDENCY"


class RankMode(StrEnum):
    FACT = "FACT"
    APPLICANT_CHOICE = "APPLICANT_CHOICE"


class RequirementGroup(StrEnum):
    COMMON = "COMMON"
    ELIGIBILITY = "ELIGIBILITY"
    EXTRA = "EXTRA"
    POST_SELECTION = "POST_SELECTION"


class RentAttachKind(StrEnum):
    HOUSE_TYPE = "HOUSE_TYPE"
    HOUSE = "HOUSE"
    RECRUIT_UNIT = "RECRUIT_UNIT"
    NOTICE = "NOTICE"


class RentStructure(StrEnum):
    DEPOSIT_MONTHLY = "DEPOSIT_MONTHLY"
    JEONSE = "JEONSE"
    INSTALLMENT = "INSTALLMENT"
    SUPPORT_LIMIT = "SUPPORT_LIMIT"


class ValueStatus(StrEnum):
    PRESENT = "PRESENT"
    NOT_APPLICABLE = "NOT_APPLICABLE"
    NOT_STATED = "NOT_STATED"
    INDIVIDUAL_NOTICE = "INDIVIDUAL_NOTICE"
    UNVERIFIED = "UNVERIFIED"


class ConversionDirection(StrEnum):
    DEPOSIT_INCREASE = "DEPOSIT_INCREASE"
    DEPOSIT_DECREASE = "DEPOSIT_DECREASE"


class DateStatus(StrEnum):
    FIXED = "FIXED"
    TBD = "TBD"
    INDIVIDUAL_NOTICE = "INDIVIDUAL_NOTICE"


class TimeQualifier(StrEnum):
    """일정 시각의 단서. "16시 이후"면 AFTER, "17시까지"면 BEFORE."""

    AFTER = "AFTER"
    BEFORE = "BEFORE"


class ScheduleEvent(StrEnum):
    NOTICE = "NOTICE"
    APPLY = "APPLY"
    DOC_TARGET_ANNOUNCE = "DOC_TARGET_ANNOUNCE"
    DOC_SUBMIT = "DOC_SUBMIT"
    APPLICATION_DELETE_DEADLINE = "APPLICATION_DELETE_DEADLINE"
    WINNER_ANNOUNCE = "WINNER_ANNOUNCE"
    CONTRACT = "CONTRACT"
    HOUSE_SEARCH_DEADLINE = "HOUSE_SEARCH_DEADLINE"
    MOVE_IN = "MOVE_IN"
    OTHER = "OTHER"


class PeriodUnit(StrEnum):
    DAYS = "DAYS"
    WEEKS = "WEEKS"
    MONTHS = "MONTHS"
    YEARS = "YEARS"


class NoticeActionKind(StrEnum):
    DOC_SUBMIT = "DOC_SUBMIT"
    HOUSE_SELECT = "HOUSE_SELECT"
    CONTRACT_NOTICE = "CONTRACT_NOTICE"
    HOUSE_SEARCH = "HOUSE_SEARCH"
    RIGHTS_ANALYSIS_REQUEST = "RIGHTS_ANALYSIS_REQUEST"
    MOVE_IN_WAIT_NOTICE = "MOVE_IN_WAIT_NOTICE"
    OTHER = "OTHER"


class RestrictionCode(StrEnum):
    DOC_SUBMITTED = "DOC_SUBMITTED"
    RESERVE_HOLD = "RESERVE_HOLD"
    SAME_NOTICE_DATE = "SAME_NOTICE_DATE"
    RESERVE_REPLACED = "RESERVE_REPLACED"
    MOVE_IN_CLEAR = "MOVE_IN_CLEAR"
    # 같은 공고에 세대당 한 번만 신청, 중복이면 전부 무효(860). 대조는 같은 공고의 본인 기록뿐이다
    SAME_NOTICE_ONCE = "SAME_NOTICE_ONCE"


class RestrictionCompareBasis(StrEnum):
    SAME_PRODUCT = "SAME_PRODUCT"
    SAME_LEGAL_TYPE = "SAME_LEGAL_TYPE"
    SAME_NOTICE_DATE_PRODUCT = "SAME_NOTICE_DATE_PRODUCT"


class RestrictionReleaseEvent(StrEnum):
    WINNER_ANNOUNCE = "WINNER_ANNOUNCE"
    DOC_SUBMIT_END = "DOC_SUBMIT_END"
    CONTRACT = "CONTRACT"
    WAITLIST_END = "WAITLIST_END"  # 예비 지위 종료(3.2 P28 제주 RESERVE_HOLD)


class RestrictionTarget(StrEnum):
    SELF = "SELF"


# 4.3 표 안에만 적힌 목록


class HouseholdItem(StrEnum):
    """세대범위정의의 item."""

    INCOME = "INCOME"
    ASSET = "ASSET"
    HOUSING = "HOUSING"
    COMMON = "COMMON"


class MemberRelation(StrEnum):
    """세대범위정의 members.relation."""

    SELF = "SELF"
    SPOUSE = "SPOUSE"
    PARENT = "PARENT"
    STEP_PARENT = "STEP_PARENT"
    CHILD = "CHILD"
    HOUSEHOLD_MEMBER = "HOUSEHOLD_MEMBER"
    OTHER = "OTHER"


class SelectionStep(StrEnum):
    """선정방식 steps. 목록 밖 값은 추출 변환에서 OTHER로 바꾼다(352)."""

    ELIGIBILITY = "ELIGIBILITY"
    PRIORITY = "PRIORITY"
    RANK = "RANK"
    POINTS = "POINTS"
    LOTTERY = "LOTTERY"
    APPLY_ORDER = "APPLY_ORDER"
    UNTIL_QUOTA = "UNTIL_QUOTA"
    OTHER = "OTHER"


class LookupTableKind(StrEnum):
    INCOME_THRESHOLD = "INCOME_THRESHOLD"
    ASSET_THRESHOLD = "ASSET_THRESHOLD"
    POINTS = "POINTS"
    LIMIT = "LIMIT"
    SUPPORT_LIMIT = "SUPPORT_LIMIT"
    SELF_PAYMENT = "SELF_PAYMENT"
    LEASE_INTEREST_RATE = "LEASE_INTEREST_RATE"
    OTHER = "OTHER"


class LookupTableOrigin(StrEnum):
    IN_NOTICE = "IN_NOTICE"
    EXTERNAL = "EXTERNAL"


class ConversionTargetKind(StrEnum):
    """전환 기준 applies_to.kind."""

    NOTICE = "NOTICE"
    RECRUIT_UNIT = "RECRUIT_UNIT"
    HOUSE_TYPE = "HOUSE_TYPE"


class ConversionLimitKind(StrEnum):
    """전환 기준 limit.kind."""

    TABLE = "TABLE"
    RATIO_OF_RENT = "RATIO_OF_RENT"
    MONTHS_OF_RENT = "MONTHS_OF_RENT"
    RATIO_OF_DEPOSIT = "RATIO_OF_DEPOSIT"


class IssueWindowKind(StrEnum):
    """서류요건 issue_window.kind."""

    AFTER = "AFTER"
    WITHIN_DAYS = "WITHIN_DAYS"


# 보조 객체(매핑표·수집시도·근거 연결·의존 역인덱스)의 목록. 객체 모델은 저장(228)·수집기에서 만든다


class LegalTypeBasis(StrEnum):
    OFFICIAL = "OFFICIAL"
    LH_CODE = "LH_CODE"


class CollectTarget(StrEnum):
    LIST = "LIST"
    DETAIL = "DETAIL"
    ATTACHMENT = "ATTACHMENT"


class EvidenceRole(StrEnum):
    CONDITION = "CONDITION"
    THRESHOLD = "THRESHOLD"
    EXCEPTION = "EXCEPTION"
    REFERENCE = "REFERENCE"


class DependencyTargetKind(StrEnum):
    USER_COLUMN = "USER_COLUMN"
    MEMBER_COLUMN = "MEMBER_COLUMN"
    LOOKUP_TABLE = "LOOKUP_TABLE"
    HOUSEHOLD_SCOPE = "HOUSEHOLD_SCOPE"
    RECRUIT_UNIT_ATTR = "RECRUIT_UNIT_ATTR"
    SELECTED = "SELECTED"


class ChangeSummaryStatus(StrEnum):
    """정정 요약(change_summary) 상태(3.2 P20)."""

    NOT_COMPUTED = "NOT_COMPUTED"
    COMPUTED = "COMPUTED"
    NO_DIFF = "NO_DIFF"
    FAILED = "FAILED"


class ChangeItemKind(StrEnum):
    SCHEDULE = "SCHEDULE"
    RENT = "RENT"
    SUPPLY = "SUPPLY"
    CONVERSION = "CONVERSION"
    ELIGIBILITY = "ELIGIBILITY"
    DOC = "DOC"


class ChangeKind(StrEnum):
    ADDED = "ADDED"
    REMOVED = "REMOVED"
    CHANGED = "CHANGED"

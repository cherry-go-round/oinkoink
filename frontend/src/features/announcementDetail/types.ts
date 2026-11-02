// 공고 상세(02)가 쓰는 데이터 타입. 지금은 mocks.ts가 채운다.
// 판정 타입은 docs/api/notice-analysis-api.md v0.3 A1·A2의 이름을 그대로 쓴다.
// 화면 컴포넌트는 이 파일의 타입만 바라보고, API를 연결할 때 api.ts만 바꾼다.

import type { DateKey } from '@/utils/date';

/** 공고 상단 요약. 공고 상세 API(S15P31A303-171) 전까지 쓰는 임시 모양이다. */
export interface AnnouncementSummary {
  id: string;
  title: string;
  agencyName: string; // 'LH'
  supplyTypeName: string; // '매입임대'
  totalHouseCount: number | null; // 총 n호. 모르면 null
  receiptStartAt: string; // '2026.10.27 10:00'
  receiptEndAt: string;
  receiptStatusLabel: string; // '접수 중'
  deadlineLabel: string | null; // '마감 D-7', '오늘 17:00 마감'
  /** 하단 [공고 원문 보기]로 여는 공고문 파일 id(A9 fileId) */
  noticeDocumentId: string;
}

/** 판정 기록·처리 상태(명세 Reference · 상태 코드 `assessmentState`). */
export type AssessmentState = 'JUDGED' | 'UPDATING' | 'FAILED' | 'NOT_SUPPORTED' | 'NOT_EVALUATED';

/** CURRENT = 지금 공고·내 정보 기준, PREVIOUS = 이전 기준으로 낸 결과 */
export type Freshness = 'CURRENT' | 'PREVIOUS';

export type DefaultTrackSource = 'MY_TRACK' | 'FIRST_MATCH' | 'ALL';

export interface DefaultTrack {
  trackId: string;
  source: DefaultTrackSource;
}

/** 신청자 유형. AI 코드 `ApplicantType`과 같다. */
export type ApplicantType =
  | 'YOUTH'
  | 'STUDENT'
  | 'JOB_SEEKER'
  | 'NEWLYWED'
  | 'SINGLE_PARENT'
  | 'ELDERLY'
  | 'GENERAL'
  | 'OTHER';

/** 공급구분. AI 코드 `SupplyClass`와 같다. */
export type SupplyClass = 'PRIORITY' | 'GENERAL' | 'VULNERABLE' | 'OTHER';

/** 경로 해당 여부(명세 Reference · 상태 코드 `idStatus`). */
export type IdStatus = 'MATCH' | 'NO_MATCH' | 'NEED_USER_INFO' | 'NEED_NOTICE_CHECK';

/** 경로 종합 판정. 좋은 순서: 지원 가능 > 입력 필요 > 확인 필요 > 지원 불가. */
export type TrackResult = 'ELIGIBLE' | 'NEEDS_INPUT' | 'NEEDS_REVIEW' | 'INELIGIBLE';

export type RankState = 'RANKED' | 'UNDETERMINED' | 'NONE' | 'LOTTERY' | 'NO_RANK_STEP';

export interface RankSummary {
  state: RankState;
  value: number | null; // RANKED일 때만 순위
}

/** 공급 배정(`allocation`). */
export interface TrackAllocation {
  targetKind: string; // 'HOUSE' 등
  targetCount: number | null;
  units: number | null;
}

/** 비교 방식(명세 3.2). */
export type ThresholdOp = '==' | '!=' | '<' | '<=' | '>' | '>=' | 'between' | 'in';

/** 값 단위(명세 3.3). 숫자가 아닌 값은 null */
export type ThresholdUnit = 'KRW' | 'KRW/month' | 'percent' | 'years' | 'months' | 'days';

export type ComparisonValue = string | number | boolean | (string | number)[];

/** 화면 문장을 만드는 비교 재료(명세 3.1). */
export interface Comparison {
  field: string;
  aggregate: 'sum' | 'max' | 'min' | null;
  threshold: {
    op: ThresholdOp;
    value: ComparisonValue;
    unit: ThresholdUnit | null;
    ref: { lookupTableId: string; axes: Record<string, unknown>; sourceLabel: string } | null;
  };
  userValue: ComparisonValue | null;
  baseDate: { kind: 'NOTICE_DATE' | 'FIXED' | 'APPLY_DATE'; date: string } | null;
}

/** 해당 아님(NO_MATCH)을 만든 조건(`blockingConditions[]`). */
export interface BlockingCondition {
  conditionId: string;
  itemCode: string;
  subjectLabel: string;
  sourceLabel: string;
  target: string; // SELF · SPOUSE · PARENT …
  comparison: Comparison | null;
}

/** 다음 행동(INPUT = 추가 질문 시트, VIEW_EVIDENCE = 근거 보기). */
export interface LinkAction {
  type: 'INPUT' | 'VIEW_EVIDENCE' | 'NONE';
  questionIds: string[];
}

export interface TrackResultDetail {
  applyUnit: 'HOUSE_TYPE' | 'RECRUIT_UNIT' | 'HOUSE' | 'NONE';
  /** 이 경로에서 떨어지면 함께 신청되는 경로 */
  autoTransferTrackId: string | null;
  blockingConditions: BlockingCondition[];
  linkAction: LinkAction | null;
}

/** `tracks[]` 한 줄. */
export interface AnalysisTrack {
  trackId: string;
  applicantType: ApplicantType;
  supplyClass: SupplyClass;
  idStatus: IdStatus;
  result: TrackResult;
  rank: RankSummary;
  allocation: TrackAllocation | null;
  eligibleUnitCount: number;
  totalUnitCount: number;
  isMyTrack: boolean;
  assessmentId: string;
  trackResult: TrackResultDetail;
}

/** A6 `PUT /me/notices/{noticeId}/my-track` 요청·응답. */
export interface MyTrackRequest {
  trackId: string;
}

export interface MyTrackResponse {
  trackId: string;
  isMyTrack: boolean;
}

/** 판정 실패 원인. ANALYSIS_FAILED = 공고 분석 실패, REQUEST_FAILED = 판정 요청 실패·오류 */
export type AssessmentFailureReason = 'ANALYSIS_FAILED' | 'REQUEST_FAILED';

/** A1·A2 응답. */
export interface AnalysisResponse {
  assessmentState: AssessmentState;
  freshness: Freshness;
  retryAfterSeconds: number | null;
  /** FAILED일 때만 원인. 그 밖에는 null */
  failureReason: AssessmentFailureReason | null;
  /** 판정 전처럼 보여 줄 경로가 없으면 null */
  defaultTrack: DefaultTrack | null;
  tracks: AnalysisTrack[];
}

/** 신청 유형 시트 모드. first: 처음 1회 팝업, change: 유형 바꾸기, repick: 정정으로 내 유형이 없어져 다시 고르기 */
export type TrackSelectSheetMode = 'first' | 'change' | 'repick';

/** 조건 결과(명세 Reference · 상태 코드 조건 `result`). 규칙 효과를 반영한 요건 통과 여부다. */
export type ConditionResult = 'MET' | 'NOT_MET' | 'NEEDS_INPUT' | 'NEEDS_REVIEW' | 'NOT_APPLICABLE';

/** 세대원 관계(판정 계약). */
export type MemberRelation =
  'SELF' | 'SPOUSE' | 'PARENT' | 'STEP_PARENT' | 'CHILD' | 'HOUSEHOLD_MEMBER' | 'OTHER';

/** 빠진 사용자 정보. 본인 칸이면 relation이 null */
export interface MissingField {
  field: string;
  relation: MemberRelation | null;
}

/** 여러 비교를 묶은 규칙의 개별 비교(명세 3.5). result는 효과를 반영하지 않은 참·거짓 */
export type ComparisonPart = Comparison & { result: ConditionResult };

/** A3 `conditions[]` 한 줄. */
export interface EligibilityCondition {
  conditionId: string;
  scope: { kind: 'COMMON' | 'RANK'; rank: number | null };
  /** 항목 코드. 고정 목록 + `INCOME_ASSET`·`POINTS_…`·`OTHER_…`. 못 정했으면 null */
  itemCode: string | null;
  subjectLabel: string;
  sourceLabel: string;
  target: string;
  result: ConditionResult;
  /** 사유 문구 틀 코드. TODO(백엔드 질문): 값 목록이 정해지면 문구 틀을 붙인다 */
  reasonCode: string | null;
  comparison: Comparison | null;
  parts: ComparisonPart[];
  causeMembers: { memberId: string; relation: MemberRelation }[];
  missingFields: MissingField[];
  tags: string[];
  linkAction: LinkAction | null;
  checkGuide: { text: string; url: string | null } | null;
  evidenceCount: number;
}

/** 순위 묶음별 결과. isBest = 대표 결과 */
export interface RankGroup {
  rank: number;
  result: TrackResult;
  isBest: boolean;
}

/** 계약까지 지켜야 할 조건(판정 결과에는 넣지 않음). */
export interface PostApplyCondition {
  conditionId: string;
  itemCode: string | null;
  sourceLabel: string;
  evidenceCount: number;
}

/** A3 `GET /me/assessments/{assessmentId}/conditions` 응답. */
export interface ConditionsResponse {
  assessmentId: string;
  basis: {
    noticeDate: string | null; // 원문에서 못 찾으면 null
    correctionApplied: boolean;
    baseDates: { kind: 'NOTICE_DATE' | 'FIXED' | 'APPLY_DATE'; date: string }[];
    todayApplyBasis: boolean;
    profileUpdatedAt: string | null;
    latestNoticeDate: string | null;
  };
  rankGroups: RankGroup[];
  conditions: EligibilityCondition[];
  postApplyConditions: PostApplyCondition[];
}

/** A4 `points.items[]` 한 줄. 감점 항목은 points가 음수, maxPoints가 0이다. */
export interface PointsItem {
  itemId: string;
  itemCode: string;
  title: string;
  state: 'SCORED' | 'NOT_MET' | 'UNDETERMINED';
  points: number | null;
  maxPoints: number;
  reasonCode: string | null;
  missingFields: MissingField[];
  proofDocumentNames: string[];
  linkAction: LinkAction | null;
  evidenceCount: number;
}

/** A4 `GET /me/assessments/{assessmentId}/ranking` 응답. 가점제가 없으면 points가 null */
export interface RankingResponse {
  assessmentId: string;
  rank: {
    state: RankState;
    value: number | null;
    basisConditions: { conditionId: string; itemCode: string; sourceLabel: string }[];
    /** 정보가 부족해 아직 확인하지 못한 더 높은 순위 */
    pendingHigherRanks: { rank: number; missingFields: MissingField[] }[];
    evidenceCount: number;
  };
  points: {
    knownTotal: number;
    /** 공고에 총점이 있을 때만 */
    maxTotal: number | null;
    undeterminedCount: number;
    items: PointsItem[];
  } | null;
}

/** 선정 단계 코드(추출 임시 목록, 명세 A5). 목록에 없으면 OTHER */
export type SelectionStepCode =
  | 'ELIGIBILITY'
  | 'PRIORITY'
  | 'RANK'
  | 'POINTS'
  | 'LOTTERY'
  | 'APPLY_ORDER'
  | 'UNTIL_QUOTA'
  | 'OTHER';

export interface SelectionMethodTrack {
  trackId: string;
  stepCodes: SelectionStepCode[];
  rankLevels: { rank: number; labels: string[] }[];
  tieBreakerSourceText: string | null;
  priorityRatio: number | null;
  shortfallTransferTrackId: string | null;
  waitlistValidity: {
    value: number;
    unit: 'DAYS' | 'WEEKS' | 'MONTHS' | 'YEARS';
    startEvent: string;
  } | null;
  evidenceCount: number;
}

/** A5 `GET /notices/{noticeId}/selection-methods` 응답. 로그인 없이 받을 수 있다 */
export interface SelectionMethodsResponse {
  noticeId: string;
  noticeDate: string;
  tracks: SelectionMethodTrack[];
}

/** 공고 정보 탭의 원문·첨부 한 줄. 열기 방식은 PDF 계열이면 앱 원문 화면, 그 밖은 내려받기다. */
export interface NoticeAttachment {
  id: string;
  title: string; // '공고문 PDF', '주택목록'
  description: string | null; // '현재 버전 · 2026.10.02'
  openMode: 'VIEWER' | 'DOWNLOAD';
  /** VIEWER면 원문 화면에서 열 파일 id(A9 fileId) */
  documentId: string | null;
  /** DOWNLOAD면 내려받을 주소 */
  downloadUrl: string | null;
}

/**
 * 공고 정보 탭(4.2 공고 원문·첨부). 공고 상세 API(-299·-301) 계약(-316) 전 임시 모양이다.
 * 연동은 S15P31A303-347.
 */
export interface NoticeInfo {
  noticeId: string;
  agencyName: string; // 'LH'
  agencyFullName: string; // '한국토지주택공사'
  supplyTypeName: string;
  noticeDate: string; // '2026.10.02'
  regionSummary: string; // '제주 제주시 외 1곳'
  totalHouseCount: number | null;
  contactPhone: string | null;
  agencyHomepageUrl: string | null;
  /** 기관의 공식 신청 페이지. 없으면 하단 '신청하러 가기'를 누를 수 없다 */
  applyUrl: string | null;
  attachments: NoticeAttachment[];
  correctionCount: number;
  /** 이전 버전 공고문. 정정이 없으면 비어 있다 */
  previousNoticeDocumentIds: string[];
}

/** 공고 일정 단계. 공고에 없는 단계는 만들지 않는다. */
export type ScheduleStepCode =
  | 'RECEIPT' // 접수
  | 'DOC_TARGET_ANNOUNCE' // 서류제출 대상자 발표
  | 'DOC_SUBMIT' // 서류 제출
  | 'WINNER_ANNOUNCE' // 당첨자·예비입주자 발표
  | 'CONTRACT' // 계약
  | 'MOVE_IN' // 입주
  | 'OTHER';

/** 날짜 상태. 확정 날짜만 날짜를 보여 주고, 나머지는 원문 표기 그대로 둔다. */
export type ScheduleDateStatus = 'FIXED' | 'TBD' | 'INDIVIDUAL_NOTICE';

/** 일정 한 단계(4.2 주요 일정). 공고 상세 API 계약(-316) 전 임시 모양이다. */
export interface NoticeScheduleStep {
  code: ScheduleStepCode;
  label: string; // 공고에 적힌 단계 이름
  dateStatus: ScheduleDateStatus;
  startDate: DateKey | null;
  startTime: string | null; // '10:00'
  /** 기간이 아니면 null */
  endDate: DateKey | null;
  endTime: string | null;
  /** '2026.11.13 17:00 이후'처럼 시작만 정해진 일정 */
  isOpenEnded: boolean;
  /** 원문 보조 문구. 예: '대상자로 선정된 경우에만 제출' */
  sourceNote: string | null;
}

/** 신청 전 서류 미리보기. 신청 기록이 없으면 잠김 안내와 예상 서류만 보여 준다. */
export interface NoticeDocumentPreview {
  /** 서류가 열리는 기준. 예: '대상자 발표 2026.11.13' */
  unlockLabel: string;
  expectedDocuments: string[];
}

/** 일정·서류 탭. 연동은 S15P31A303-346. */
export interface NoticeSchedule {
  noticeId: string;
  steps: NoticeScheduleStep[];
  documentPreview: NoticeDocumentPreview | null;
}

/** 임대조건 값 상태(4.2 임대조건 표시). 값이 있을 때만 amount가 있다. */
export type RentValueStatus =
  | 'VALUE'
  | 'NOT_APPLICABLE' // 해당 없음
  | 'NOT_STATED' // 공고 미기재
  | 'INDIVIDUAL_NOTICE' // 추후 개별 안내
  | 'UNCONFIRMED'; // 미확인(추출 실패 등)

export interface RentValue {
  status: RentValueStatus;
  /** 원 단위. VALUE일 때만 있다 */
  amount: number | null;
}

/** 주택 탭 카드 한 장(단지·모집단위). 금액은 원, 면적은 ㎡. 공고 상세 API 계약(-316) 전 임시 모양이다. */
export interface HousingUnitSummary {
  id: string;
  name: string; // '다산역 행복주택'
  address: string; // '경기 남양주시 다산동'
  /** 내 신청 유형 기준 보증금·월 임대료 범위. 아직 모르면 null */
  depositRange: { min: number; max: number } | null;
  rentRange: { min: number; max: number } | null;
  areaRange: { min: number; max: number } | null;
  totalHouseholds: number | null;
}

/** 주택 탭 목록. 내 신청 유형에 배정된 주택만 담는다. 연동은 S15P31A303-328. */
export interface HousingUnitList {
  noticeId: string;
  /** 공고 전체 주택(모집단위) 수 */
  totalUnitCount: number;
  units: HousingUnitSummary[];
}

/** 주택형 한 줄(임대조건 표). */
export interface HouseTypeCondition {
  code: string; // '26A'
  exclusiveArea: number; // 전용면적 ㎡
  /** 내 신청 유형 모집호수. 모르면 null */
  myRecruitCount: number | null;
  totalRecruitCount: number | null;
  deposit: RentValue;
  rent: RentValue;
}

/**
 * 주택형별 보증금 전환 기준. 공고가 전환 기준을 정한 주택형만 있다.
 * 실제 계산은 BE(-250)가 하고, 지금은 목 기준으로 FE가 계산한다(연동 -345).
 */
export interface DepositConversionRule {
  houseTypeCode: string;
  baseDeposit: number;
  baseRent: number;
  minDeposit: number;
  maxDeposit: number;
  /** 보증금을 움직이는 단위(원). 예: 1,000,000 */
  stepAmount: number;
  /** 연 전환율(%). 예: 6.0 */
  annualRatePercent: number;
}

/** 주택 상세(단지 하나). 연동은 S15P31A303-328·345. */
export interface HousingUnitDetail {
  id: string;
  noticeId: string;
  noticeTitle: string;
  noticeDate: string; // '2026.10.16'
  name: string;
  fullAddress: string; // '경기 남양주시 다산동 6100 · 다산역 A-3블록'
  houseTypes: HouseTypeCondition[];
  conversionRules: DepositConversionRule[];
  /** 전환 조건 아래 원문 문구. 예: '전환율 연 6.0% · 100만 원 단위 · 계약할 때 신청해요' */
  conversionSourceText: string | null;
  supplyInfo: { label: string; value: string }[];
  evidence: { documentId: string; pageLabel: string; title: string } | null;
}

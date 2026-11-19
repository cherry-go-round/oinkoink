// 공고 상세(02)가 쓰는 데이터 타입. 지금은 mocks.ts가 채운다.
// 판정 타입은 docs/api/notice-analysis-api.md v0.3 A1·A2의 이름을 그대로 쓴다.
// 화면 컴포넌트는 이 파일의 타입만 바라보고, API를 연결할 때 api.ts만 바꾼다.

import type { AgencyCode, NoticeReceipt, SupplyDisplayType } from '@/features/notice/types';
import type { DocumentKind } from '@/features/evidence/types';
import type { DateKey } from '@/utils/date';

/** 공급 틀. 주택 탭·임대조건 표의 모양을 정한다. 단지형·호별형·물색형 */
export type SupplyFrame = 'COMPLEX' | 'UNIT' | 'SEARCH';

/** A14 `GET /notices/{noticeId}` 공고 요약. 접수 정보는 A11 목록 카드와 같은 모양이다. */
export interface NoticeSummaryResponse {
  /** 접수 상태를 계산한 시각(KST). D-day는 기기 시계 대신 이 날짜로 센다 */
  asOf: string;
  noticeId: string;
  /** 원문에서 못 찾으면 null */
  noticeDate: DateKey | null;
  title: string;
  agency: AgencyCode;
  displayType: SupplyDisplayType | null;
  supplyTypeName: string | null;
  /** 미매핑이면 null */
  supplyFrame: SupplyFrame | null;
  /** 셀 수 없으면 null → '총 n호' 생략 */
  totalUnits: number | null;
  receipt: NoticeReceipt;
  canceled: boolean;
  corrected: boolean;
  /** 기관 게시글 주소. 「신청하러 가기」 */
  applyUrl: string | null;
  /** 「공고 원문 보기」로 여는 공고문 파일 id. 없으면 null → applyUrl로 연다 */
  noticeFileId: string | null;
  /** 현재 회원이 스크랩(북마크)했는지(-738). 비로그인이면 false */
  bookmarked: boolean;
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
    /** 기준표(`ref`)에서 금액을 찾지 못하면 null이다(실서버 11/19, -822) */
    value: ComparisonValue | null;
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
export interface AssessmentTrack {
  trackId: string;
  applicantType: ApplicantType;
  supplyClass: SupplyClass;
  idStatus: IdStatus;
  result: TrackResult;
  /** 순위 요약. 판정 엔진이 순위를 내지 않은 유형은 null로 온다(실서버 11/06 확인) */
  rank: RankSummary | null;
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
export interface AssessmentResponse {
  assessmentState: AssessmentState;
  freshness: Freshness;
  retryAfterSeconds: number | null;
  /** FAILED일 때만 원인. 그 밖에는 null */
  failureReason: AssessmentFailureReason | null;
  /** 판정 전처럼 보여 줄 경로가 없으면 null */
  defaultTrack: DefaultTrack | null;
  tracks: AssessmentTrack[];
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
  /** 사유 코드(명세 `reasonCode` 표). 새 코드가 올 수 있어 문자열로 받고, 모르면 기본 문구를 쓴다 */
  reasonCode: string | null;
  comparison: Comparison | null;
  parts: ComparisonPart[];
  causeMembers: { memberId: string; relation: MemberRelation }[];
  missingFields: MissingField[];
  tags: string[];
  linkAction: LinkAction | null;
  checkGuide: { text: string; url: string | null } | null;
  evidenceCount: number;
  /**
   * 직접 확인 줄(`reasonCode` `DIRECT_CHECK`)이면 「해당 없음」으로 체크했는지(A31·A32, -665). 그 밖의 줄은 null.
   * 체크해도 `result`는 바뀌지 않는다.
   */
  checked: boolean | null;
}

/** A31 체크·A32 체크 풀기 응답(-665). `checked`는 처리한 뒤 상태다 */
export interface DirectCheckResponse {
  conditionId: string;
  checked: boolean;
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

/** 가점 항목의 점수 구간 하나. 감점은 points가 음수다. */
export interface PointsTier {
  label: string;
  points: number;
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
  /** 점수 구간(-464). 이 칸이 없는 서버 응답에서는 구간을 그리지 않는다 */
  tiers?: PointsTier[];
  /** 하나만 인정하는 항목 묶음(-464) */
  exclusiveGroup?: string | null;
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

/** 첨부 열기 방식. PDF는 앱 원문 뷰어, PDF가 아니면 내려받기, 서버가 파일을 받지 못했으면 기관 원문(A10). */
export type NoticeOpenAction = 'PDF_VIEWER' | 'DOWNLOAD' | 'EXTERNAL_LINK';

/** 실제 파일 형식(추출 `FileFormat`). */
export type NoticeFileFormat = 'PDF' | 'HWP' | 'HWPX' | 'XLS' | 'XLSX' | 'ZIP' | 'OTHER';

/** A10 `files[]` 한 줄. 화면에 보이는 문서 이름은 FE가 `kind`로 만든다. */
export interface NoticeFile {
  /** 문서 id. A9와 원문 뷰어에 넘긴다 */
  fileId: string;
  kind: DocumentKind;
  format: NoticeFileFormat;
  /** 기관이 붙인 분류 라벨 원문. 예: '공고문(PDF)'. 없을 수 있다 */
  categoryLabel: string | null;
  /** 원문 파일명 */
  fileName: string;
  openAction: NoticeOpenAction;
  /** 기관 원문 주소. 늘 있다 */
  sourceUrl: string;
  /** 한 줄로 보이는 원본 파일(예: PDF로 바꾸기 전 HWP). 없으면 null */
  originalFile: {
    fileId: string;
    format: NoticeFileFormat;
    openAction: NoticeOpenAction;
    sourceUrl: string;
  } | null;
}

/** A10 `GET /notices/{noticeId}/files` 응답. 공고의 현재 버전 문서를 기관 첨부 순서대로 준다. */
export interface NoticeFilesResponse {
  noticeId: string;
  /** 현재 공고 버전의 공고일. 모르면 null */
  noticeDate: DateKey | null;
  files: NoticeFile[];
}

/** A9 `GET /files/{fileId}/access` 응답. 서명 주소는 5분이면 만료돼 열 때마다 새로 받는다. */
export interface FileAccessResponse {
  fileId: string;
  openAction: NoticeOpenAction;
  /** 서명 주소로 열 수 있으면 true */
  available: boolean;
  url: string | null;
  expiresAt: string | null;
  unavailableReason: 'NOT_COLLECTED' | 'SIGNING_UNAVAILABLE' | null;
  /** 열 수 없으면 이 기관 원문 주소를 연다 */
  sourceUrl: string;
}

/** A30 평면도 한 장(-628). 기관 공고 화면·마이홈포털·SH주택정보에서 받은 주택형별 평면도다. */
export interface FloorPlanItem {
  /** 문서 id. A9로도 열 수 있다 */
  fileId: string;
  /** 주택형 기관 원값. 예: '31A(청년)', '49A', '36L', '29S'. 한 장에 모든 형이 있으면 null */
  houseType: string | null;
  /** 평면도가 속한 단지 이름 원값. 모르면 null(단지 하나 공고) */
  complexName: string | null;
  /** `complexName`이 글자까지 같은 기관 단지의 A28 순번(-785). 같은 이름 단지가 없으면 null */
  complexIndex?: number | null;
  /** AI가 LH 공급 주택형에 맞춰 저장한 주택형 키(-799). 비교는 `isSameHouseTypeKey`. 없으면 null */
  houseTypeKey?: string | null;
  /** 원문 파일명이나 탭 이름 */
  fileName: string;
  /** 화면에 「출처」로 적는 이름. 예: 'LH청약플러스', '마이홈포털' */
  sourceName: string;
  /** 기관 원문 이미지 주소(원문 링크) */
  sourceUrl: string;
  /** 받은 이미지의 서명 주소(5분). 받지 못했으면 null이고 원문 링크만 보여 준다 */
  imageUrl: string | null;
  expiresAt: string | null;
}

/** A30 `GET /notices/{noticeId}/floor-plans` 응답. 단지 이름 → 주택형 순서다. */
export interface NoticeFloorPlansResponse {
  noticeId: string;
  floorPlans: FloorPlanItem[];
}

/** 공고 정보 탭 한 화면. 공고 요약(A14)과 첨부 목록(A10)을 묶는다. */
export interface NoticeInfo {
  summary: NoticeSummaryResponse;
  files: NoticeFilesResponse;
}

/**
 * 일정 이벤트 코드(AI 추출 `ScheduleEvent`). 명세는 `APPLY`만 확정이고 나머지는 추출 계약의 값이다(A16 추가 확인).
 * 서버가 이 밖의 코드를 줘도 화면이 깨지지 않게 응답 타입은 문자열로 받는다.
 */
export type ScheduleEventCode =
  | 'NOTICE' // 공고
  | 'APPLY' // 접수
  | 'DOC_TARGET_ANNOUNCE' // 서류제출 대상자 발표
  | 'DOC_SUBMIT' // 서류 제출
  | 'APPLICATION_DELETE_DEADLINE' // 신청 취소 마감
  | 'WINNER_ANNOUNCE' // 당첨자·예비입주자 발표
  | 'CONTRACT' // 계약
  | 'HOUSE_SEARCH_DEADLINE' // 주택 물색 마감
  | 'MOVE_IN' // 입주
  | 'OTHER';

/** 날짜 상태. 확정 날짜만 날짜를 보여 주고, 나머지는 원문 표기 그대로 둔다. */
export type ScheduleDateStatus = 'FIXED' | 'TBD' | 'INDIVIDUAL_NOTICE';

/** A16 `events[]` 한 줄. 공고에 적힌 이벤트만 기재 순서대로 온다. */
export interface ScheduleEvent {
  /** `ScheduleEventCode` 중 하나. 모르는 코드면 `sourceLabel`로 이름을 붙인다 */
  event: string;
  /** 원문 일정 표기. 「16:00 이후」·「추후 공지」 같은 원문도 여기에 온다 */
  sourceLabel: string | null;
  /** null이면 공고 공통 */
  trackId: string | null;
  recruitGroup: { id: string; name: string } | null;
  dateStatus: ScheduleDateStatus;
  /** 확정이 아니면 null. time은 원문에 있을 때만 */
  start: { date: DateKey; time?: string | null } | null;
  /** 하나짜리 날짜면 null */
  end: { date: DateKey; time?: string | null } | null;
  timeQualifier: 'AFTER' | 'BEFORE' | null;
  sourceText: string | null;
  condition: string | null;
  /** 이 일정이 해당하는 대상(-617). 모두에게 같은 일정이면 빈 목록이고, 이전 서버 응답에는 없다 */
  appliesIf?: ScheduleAppliesIf[];
}

/** 일정이 해당하는 대상 하나(A16 `appliesIf`). 코드는 추출 그대로다 */
export interface ScheduleAppliesIf {
  /** `CHANNEL`(신청 방법)·`RANK`(순위)·`INCOME`(소득 구간) 등 */
  key: string;
  /** 둘 이상이면 그중 하나에 해당하는 사람의 일정이다. 예: RANK `['1', '2', '3']` */
  values: string[];
}

/** A16 `GET /notices/{noticeId}/schedule?trackId=` 응답. trackId를 주면 공고 공통 일정과 그 신청 구분 일정만 온다. */
export interface ScheduleResponse {
  /** 기준 시각(KST). 진행 중 단계·D-day는 이 날짜로 센다 */
  asOf: string;
  noticeId: string;
  events: ScheduleEvent[];
}

/**
 * 일정 탭. 일정은 A16이다. 서류는 신청 기록 기준(B20, 신청 관리)이라 공고 상세에서는 보여 주지 않는다(-764).
 */
export interface NoticeSchedule {
  schedule: ScheduleResponse;
}

/** 임대조건 값 상태(추출 `value_status` 코드). A15 `rentStatus`·A17 `valueStatus`가 같은 값을 쓴다. */
export type RentValueStatus =
  | 'PRESENT' // 값 있음
  | 'NOT_APPLICABLE' // 해당 없음
  | 'NOT_STATED' // 공고 미기재
  | 'INDIVIDUAL_NOTICE' // 추후 개별 안내
  | 'UNVERIFIED'; // 미확인(추출 실패 등)

export interface NumberRange {
  min: number;
  max: number;
}

/** A15 `units[]` 한 장(단지·주택군·지역). 금액은 원, 면적은 ㎡. */
export interface RecruitUnit {
  recruitUnitId: string;
  /**
   * 이 모집단위에 이은 기관 단지의 A28 `complexes[]` 순번(-785). AI가 적재 때 이은 LH 공고만 있고, 없으면 null이다.
   * 없으면 화면이 이름으로 맞춘다(`findComplexForUnit`).
   */
  complexIndex?: number | null;
  /** 모집 구분(예: 재공급). 공고가 나누지 않았으면 null */
  recruitGroup: { id: string; name: string } | null;
  unitKind: string | null;
  name: string;
  regionLabel: string | null;
  houseCount: number | null;
  /** 공급 배정이 있는 주택형(배정 순서). 찜(F2)이 받는 주택형과 같다(-560). 없으면 빈 배열 */
  houseTypes: string[];
  /**
   * `houseTypes`의 주택형 → 저장된 주택형 키(-799). AI가 LH 공급 주택형에 맞춘 것만 있다. 키가 없는 공고(SH·GH·매입)와
   * 옛 응답은 비었거나 없다
   */
  houseTypeKeys?: Record<string, string>;
  /** 단지형·호별형만. 없으면 null */
  areaRange: NumberRange | null;
  depositRange: NumberRange | null;
  monthlyRentRange: NumberRange | null;
  rentStatus: RentValueStatus | null;
  /** 같은 주택형에 적용 조건이 다른 행이 둘 이상 */
  rentConditional: boolean;
  /** 호별형만. false면 「계약 시 안내」 */
  houseListPublic: boolean | null;
  /** 물색형만. 전세금 지원 한도 최대(원) */
  supportLimitMax: number | null;
}

/** A28 단지 반경 생활시설 한 곳. */
export interface NearbyPlace {
  name: string;
  distanceM: number;
  latitude: number;
  longitude: number;
}

/** A28 생활시설 종류 하나(카카오 카테고리). count는 반경 안 전체, places는 가까운 순 최대 5곳 */
export interface NearbyCategory {
  /** 예: 'SW8' 지하철역, 'MT1' 대형마트 */
  code: string;
  label: string;
  /** 이 종류만의 반경(m). 없으면 단지 `nearby.radiusM`이다. 버스 정류장은 500 (-522) */
  radiusM?: number | null;
  count: number;
  places: NearbyPlace[];
}

/** A28 단지 하나. 좌표·주변 시설은 배치가 미리 구한 값이고, 못 찾으면 서버가 칸을 뺀다. */
export interface NoticeComplex {
  /** 기관 목록 순번(0부터, -785). A15 모집단위·A30 평면도의 `complexIndex`가 이 값을 가리킨다 */
  complexIndex?: number;
  /** 기관이 준 단지명. A15 모집단위 이름과 다를 수 있다 */
  name?: string | null;
  /** 표준 도로명주소. 못 찾았으면 기관 원문 주소 */
  address?: string | null;
  latitude?: number | null;
  longitude?: number | null;
  householdCount?: number | null;
  /** 입주 예정월 원값. 형식이 공고마다 다르다 */
  moveInMonth?: string | null;
  nearby?: { radiusM: number; categories: NearbyCategory[] } | null;
  /**
   * 단지 사진 한 장(-737). 단지가 하나인 LH 공고만 「전경사진」 → 「단지조감도」이고, 그 밖은 서버가 칸을 뺀다.
   * `url`은 5분 서명 주소다.
   */
  photo?: { fileId: string; label: string; url?: string | null; expiresAt?: string | null } | null;
}

/** A28 `GET /notices/{noticeId}/complexes` 응답. 단지 목록을 주지 않는 공고는 빈 배열이다. */
export interface NoticeComplexesResponse {
  noticeId: string;
  complexes: NoticeComplex[];
}

/** A15 `GET /notices/{noticeId}/recruit-units?trackId=` 응답. trackId를 주면 그 신청 구분에 배정된 모집단위만 온다. */
export interface RecruitUnitsResponse {
  noticeId: string;
  supplyFrame: SupplyFrame | null;
  trackId: string | null;
  /** 공고 전체 모집단위 수 */
  totalUnitCount: number;
  units: RecruitUnit[];
}

/** A17 행의 적용 대상 조건. 전원이면 행의 condition이 null이다. */
export interface RentCondition {
  /** 추출 `applies_if_key`. 예: 'INCOME=NONE', 'RANK=2,3' */
  key: string;
  /** 내 판정 기록 기준 해당 여부. 판정 기록이 없으면 null */
  appliesToMe: 'TRUE' | 'FALSE' | 'UNKNOWN' | null;
  missingFields: MissingField[];
}

/** A17 `rows[]` 한 줄(주택형·주택·모집단위·공고 단위 임대조건). 금액은 원, 값이 없으면 null(0으로 채우지 않음). */
export interface RentConditionRow {
  rentConditionId: string;
  attachKind: 'HOUSE_TYPE' | 'HOUSE' | 'RECRUIT_UNIT' | 'NOTICE';
  /** 단지형 주택형 원문. 예: '26A' */
  houseType: string | null;
  /** 저장된 주택형 키(-799). 표기가 달라도(「16AS (주거약자)」 ↔ 「16AS」) 키가 같으면 같은 주택형이다. 없으면 null */
  houseTypeKey?: string | null;
  /** 호별형 주택 */
  house: {
    houseId: string;
    address: string | null;
    buildingName: string | null;
    dong: string | null;
    ho: string | null;
  } | null;
  trackId: string | null;
  condition: RentCondition | null;
  rentStructure: 'DEPOSIT_MONTHLY' | 'JEONSE' | 'INSTALLMENT' | 'SUPPORT_LIMIT';
  valueStatus: RentValueStatus;
  exclusiveAreaM2: number | null;
  deposit: number | null;
  monthlyRent: number | null;
  depositBreakdown: { downPayment: number | null; balance: number | null } | null;
  /** 공고 표 「최대 전환 시」 증액 끝 {보증금, 월 임대료}. -754 전 추출은 감액 끝이 들어 있을 수 있다 */
  maxConversion: { deposit: number | null; monthlyRent: number | null } | null;
  /** 감액 끝 「최대 전환 시」(-755, -754 추출부터). 없으면 null. 화면에는 아직 보이지 않는다 */
  minConversion: { deposit: number | null; monthlyRent: number | null } | null;
  installmentInitial: number | null;
  /** 호별형에서 금액 대신. 예: '시중 시세 40~50%' */
  marketRateRatio: { min: number | null; max: number | null; sourceText: string | null } | null;
  leaseTerm: {
    initialYears: number | null;
    renewals: number | null;
    maxYears: number | null;
    note: string | null;
  } | null;
  /** track = 요청 신청 구분의 공급 호수(trackId가 없으면 null), total = 이 주택형 전체. 셀 수 없으면 null */
  units: { track: number | null; total: number | null } | null;
  amountBasisDate: DateKey | null;
  amountBasisNote: string | null;
  /** 보증금 전환(A18)을 열 수 있는지 */
  conversionAvailable: boolean;
  evidenceCount: number;
}

/** A17 물색형 한도·부담·금리 표. 다른 공급 틀이면 빈 배열이다. */
export interface RentLookupTable {
  tableKind: 'SUPPORT_LIMIT' | 'SELF_PAYMENT' | 'LEASE_INTEREST_RATE';
  sourceLabel: string;
  axes: { name: string; values: (string | number)[] }[];
  cells: Record<string, number>;
  unit: string;
  evidenceCount: number;
}

/** A17 `GET /notices/{noticeId}/rent-conditions?recruitUnitId=&trackId=` 응답. */
export interface RentConditionsResponse {
  noticeId: string;
  noticeDate: DateKey | null;
  recruitUnitId: string | null;
  trackId: string | null;
  supplyFrame: SupplyFrame | null;
  rows: RentConditionRow[];
  lookupTables: RentLookupTable[];
}

/**
 * A18 보증금 전환 상태. `AVAILABLE`이 아니면 계산 없이 문구만 보인다.
 * NO_RULE = 공고에 전환 규정 없음, RULE_INCOMPLETE = 이율·단위·한도 중 빠짐, NO_BASE_AMOUNT = 기본 금액 없음
 */
export type DepositConversionState = 'AVAILABLE' | 'NO_RULE' | 'RULE_INCOMPLETE' | 'NO_BASE_AMOUNT';

/** A18 `directions[]`. 공고가 정한 방향만 온다. */
export interface DepositConversionDirection {
  /** 추출 전환 규칙 ID. A8 `CONVERSION_RULE` 근거를 열 때 쓴다 */
  conversionRuleId?: string | null;
  /** DEPOSIT_INCREASE = 보증금 증액·월 임대료 감액, DEPOSIT_DECREASE = 반대 */
  direction: 'DEPOSIT_INCREASE' | 'DEPOSIT_DECREASE';
  /** 연 이율. 0.06 = 6% */
  annualRate: number;
  /** 조정 단위(원). 예: 1,000,000 */
  stepAmount: number;
  limit: { kind: string; value: number } | null;
  rentFloor: number | null;
  /** 이 방향을 못 쓰는 대상이 있다. 나에게 해당하는지는 판단하지 않고 안내만 한다 */
  restricted: boolean;
  /** 공고 산식 원문. 있으면 그대로 보인다 */
  formulaText: string | null;
  rounding: string | null;
  evidenceCount: number;
}

/** A18 `GET /notices/{noticeId}/rent-conditions/{rentConditionId}/conversion` 응답. 계산은 BE가 하고 FE는 고른 단계를 보인다. */
export interface DepositConversionResponse {
  rentConditionId: string;
  houseType: string | null;
  /** 공고일. 확인하지 못했으면 null */
  noticeDate: DateKey | null;
  state: DepositConversionState;
  /** 기본 보증금·월 임대료. NO_BASE_AMOUNT면 null */
  base: { deposit: number; monthlyRent: number } | null;
  directions: DepositConversionDirection[];
  /** 고를 수 있는 보증금과 그때 예상 월 임대료. 보증금 오름차순, 기본 금액 포함. 첫·끝이 슬라이더 최소·최대 */
  steps: { deposit: number; monthlyRent: number }[];
  /**
   * 규칙은 있지만 확정하지 못한 방향(-755). 그 방향은 `directions`·`steps`에서 빠지고 다른 방향은 그대로 온다.
   * 모든 방향이 빠지면 `state`가 RULE_INCOMPLETE다. 없으면 빈 배열
   */
  incompleteDirections: DepositConversionDirection['direction'][];
}

/** 보증금 전환 계산 하나. A17 행마다 A18을 부른다(-793). */
export interface DepositConversionOption {
  /** 부른 A17 행 */
  rentConditionId: string;
  /** 그 행 이름(`getRentRowTitle`) */
  houseType: string;
  conversion: DepositConversionResponse;
}

/**
 * 주택 상세 한 화면에 필요한 값. A17에는 단지 이름·주소·공고명이 없어
 * A14(공고명·공급유형)와 A15(같은 신청 구분으로 찾은 단지)를 함께 쓴다.
 */
export interface RecruitUnitDetail {
  summary: NoticeSummaryResponse;
  /** A15에서 찾은 단지. 그 신청 구분에 배정이 없으면 null */
  unit: RecruitUnit | null;
  rentConditions: RentConditionsResponse;
}

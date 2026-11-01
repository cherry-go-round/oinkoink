// 공고 상세(02)가 쓰는 데이터 타입. 지금은 mocks.ts가 채운다.
// 판정 타입은 docs/api/notice-analysis-api.md v0.3 4장(A1·A2)의 이름을 그대로 쓴다.
// 화면 컴포넌트는 이 파일의 타입만 바라보고, API를 연결할 때 api.ts만 바꾼다.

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

/** 판정 기록·처리 상태(13장 `judgmentState`). */
export type JudgmentState = 'READY' | 'UPDATING' | 'FAILED' | 'UNSUPPORTED' | 'NOT_EVALUATED';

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

/** 경로 해당 여부(13장 `idStatus`). */
export type IdStatus = 'MATCH' | 'NO_MATCH' | 'NEED_USER_INFO' | 'NEED_NOTICE_CHECK';

/** 경로 종합 판정. 좋은 순서: 지원 가능 > 입력 필요 > 확인 필요 > 지원 불가. */
export type TrackResult = 'ELIGIBLE' | 'NEEDS_INPUT' | 'NEEDS_REVIEW' | 'INELIGIBLE';

export type RankState = 'RANKED' | 'UNDETERMINED' | 'NONE' | 'LOTTERY' | 'NO_RANK_STEP';

export interface RankSummary {
  state: RankState;
  value: number | null; // RANKED일 때만 순위
}

/**
 * `tracks[]` 중 공고 상세 컨테이너가 쓰는 칸.
 * TODO(S15P31A303-199): allocation·eligibleUnitCount·trackResult 등 나머지 칸을 더한다.
 */
export interface AnalysisTrack {
  trackId: string;
  applicantType: ApplicantType;
  supplyClass: SupplyClass;
  idStatus: IdStatus;
  result: TrackResult;
  rank: RankSummary;
  isMyTrack: boolean;
  evaluationId: string;
}

/** A1·A2 응답. */
export interface AnalysisResponse {
  judgmentState: JudgmentState;
  freshness: Freshness;
  retryAfterSeconds: number | null;
  /** 판정 전처럼 보여 줄 경로가 없으면 null */
  defaultTrack: DefaultTrack | null;
  tracks: AnalysisTrack[];
}

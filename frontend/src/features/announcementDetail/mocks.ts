// 공고 상세 목 데이터. 공고 요약은 제주 청년매입 공고, 경로·판정은 Figma 확정 화면(`721:755`)의 예시를 옮겼다.
// 오늘을 2026-10-28로 두고 마감 문구를 미리 계산했다(공고 목록 목 데이터와 같은 날).
// TODO(S15P31A303-171·179): 공고 상세·판정 API를 연결하면 이 파일 대신 응답을 쓴다.

import type { AnalysisResponse, AnalysisTrack, AnnouncementSummary } from './types';

const JEJU_SUMMARY: Omit<AnnouncementSummary, 'id'> = {
  title: '제주 청년 매입임대주택 입주자 모집 공고',
  agencyName: 'LH',
  supplyTypeName: '매입임대',
  totalHouseCount: 23,
  receiptStartAt: '2026.10.27 10:00',
  receiptEndAt: '2026.11.04 17:00',
  receiptStatusLabel: '접수 중',
  deadlineLabel: '마감 D-7',
  // 원문 뷰어 목 데이터(features/evidence/mocks.ts)의 제주 공고문 파일 id
  noticeDocumentId: 'DOC-b40127b8ea0f0d07',
};

/** 공고 id별 요약. 목록에 없는 id로 들어와도 화면을 볼 수 있게 제주 공고 내용을 쓴다. */
export function findMockSummary(noticeId: string): AnnouncementSummary {
  return { id: noticeId, ...JEJU_SUMMARY };
}

const READY_TRACKS: AnalysisTrack[] = [
  {
    trackId: 'track-priority-youth',
    applicantType: 'YOUTH',
    supplyClass: 'PRIORITY',
    idStatus: 'MATCH',
    result: 'ELIGIBLE',
    rank: { state: 'RANKED', value: 1 },
    isMyTrack: false,
    evaluationId: 'eval-priority-youth',
  },
  {
    trackId: 'track-general-youth',
    applicantType: 'YOUTH',
    supplyClass: 'GENERAL',
    idStatus: 'MATCH',
    result: 'ELIGIBLE',
    rank: { state: 'RANKED', value: 2 },
    isMyTrack: false,
    evaluationId: 'eval-general-youth',
  },
  {
    trackId: 'track-other',
    applicantType: 'OTHER',
    supplyClass: 'OTHER',
    idStatus: 'NEED_NOTICE_CHECK',
    result: 'NEEDS_REVIEW',
    rank: { state: 'UNDETERMINED', value: null },
    isMyTrack: false,
    evaluationId: 'eval-other',
  },
  {
    trackId: 'track-priority-engaged',
    applicantType: 'NEWLYWED',
    supplyClass: 'PRIORITY',
    idStatus: 'NEED_USER_INFO',
    result: 'NEEDS_INPUT',
    rank: { state: 'UNDETERMINED', value: null },
    isMyTrack: false,
    evaluationId: 'eval-priority-engaged',
  },
  {
    trackId: 'track-priority-student',
    applicantType: 'STUDENT',
    supplyClass: 'PRIORITY',
    idStatus: 'NO_MATCH',
    result: 'INELIGIBLE',
    rank: { state: 'NONE', value: null },
    isMyTrack: false,
    evaluationId: 'eval-priority-student',
  },
];

const READY_ANALYSIS: AnalysisResponse = {
  judgmentState: 'READY',
  freshness: 'CURRENT',
  retryAfterSeconds: null,
  defaultTrack: { trackId: 'track-priority-youth', source: 'FIRST_MATCH' },
  tracks: READY_TRACKS,
};

/** 개발 중 판정 상태를 바꿔 보는 시나리오. API를 연결하면 지운다. */
export const mockAnalysisScenarios = {
  ready: { label: '판정 완료', analysis: READY_ANALYSIS },
  analyzing: {
    label: '분석 중',
    analysis: {
      judgmentState: 'UPDATING',
      freshness: 'CURRENT',
      retryAfterSeconds: 3,
      defaultTrack: null,
      tracks: [],
    },
  },
  correcting: {
    label: '정정 반영 중',
    analysis: { ...READY_ANALYSIS, judgmentState: 'UPDATING', freshness: 'PREVIOUS' },
  },
  failed: {
    label: '분석 실패',
    analysis: { ...READY_ANALYSIS, judgmentState: 'FAILED', freshness: 'PREVIOUS' },
  },
  unsupported: {
    label: '미지원',
    analysis: {
      judgmentState: 'UNSUPPORTED',
      freshness: 'CURRENT',
      retryAfterSeconds: null,
      defaultTrack: null,
      tracks: [],
    },
  },
  notEvaluated: {
    label: '프로필 없음',
    analysis: {
      judgmentState: 'NOT_EVALUATED',
      freshness: 'CURRENT',
      retryAfterSeconds: null,
      defaultTrack: null,
      tracks: [],
    },
  },
} satisfies Record<string, { label: string; analysis: AnalysisResponse }>;

export type MockAnalysisScenarioKey = keyof typeof mockAnalysisScenarios;

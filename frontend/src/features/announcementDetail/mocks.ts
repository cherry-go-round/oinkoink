// 공고 상세 목 데이터. 공고 요약은 제주 청년매입 공고, 경로·판정은 Figma 확정 화면(`721:755`)의 예시를 옮겼다.
// 오늘을 2026-10-28로 두고 마감 문구를 미리 계산했다(공고 목록 목 데이터와 같은 날).
// TODO(S15P31A303-171·179): 공고 상세·판정 API를 연결하면 이 파일 대신 응답을 쓴다.

import type {
  AnalysisResponse,
  AnalysisTrack,
  AnnouncementSummary,
  TrackResultDetail,
} from './types';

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

const NO_BLOCKING: TrackResultDetail = {
  applyUnit: 'HOUSE',
  autoTransferTrackId: null,
  blockingConditions: [],
  nextAction: null,
};

const READY_TRACKS: AnalysisTrack[] = [
  {
    trackId: 'track-priority-youth',
    applicantType: 'YOUTH',
    supplyClass: 'PRIORITY',
    idStatus: 'MATCH',
    result: 'ELIGIBLE',
    rank: { state: 'RANKED', value: 1 },
    allocation: { targetKind: 'HOUSE', targetCount: 12, units: 23 },
    eligibleUnitCount: 1,
    totalUnitCount: 1,
    isMyTrack: false,
    evaluationId: 'eval-priority-youth',
    // 우선공급에서 떨어지면 일반공급으로 함께 신청된다(공고문 '낙첨자 일반공급 전환').
    trackResult: { ...NO_BLOCKING, autoTransferTrackId: 'track-general-youth' },
  },
  {
    trackId: 'track-general-youth',
    applicantType: 'YOUTH',
    supplyClass: 'GENERAL',
    idStatus: 'MATCH',
    result: 'ELIGIBLE',
    rank: { state: 'RANKED', value: 2 },
    allocation: { targetKind: 'HOUSE', targetCount: 11, units: 23 },
    eligibleUnitCount: 1,
    totalUnitCount: 1,
    isMyTrack: false,
    evaluationId: 'eval-general-youth',
    trackResult: NO_BLOCKING,
  },
  {
    trackId: 'track-other',
    applicantType: 'OTHER',
    supplyClass: 'OTHER',
    idStatus: 'NEED_NOTICE_CHECK',
    result: 'NEEDS_REVIEW',
    rank: { state: 'UNDETERMINED', value: null },
    allocation: null,
    eligibleUnitCount: 0,
    totalUnitCount: 1,
    isMyTrack: false,
    evaluationId: 'eval-other',
    trackResult: { ...NO_BLOCKING, nextAction: { type: 'VIEW_EVIDENCE', questionIds: [] } },
  },
  {
    trackId: 'track-priority-newlywed',
    applicantType: 'NEWLYWED',
    supplyClass: 'PRIORITY',
    idStatus: 'NEED_USER_INFO',
    result: 'NEEDS_INPUT',
    rank: { state: 'UNDETERMINED', value: null },
    allocation: null,
    eligibleUnitCount: 0,
    totalUnitCount: 1,
    isMyTrack: false,
    evaluationId: 'eval-priority-newlywed',
    trackResult: {
      ...NO_BLOCKING,
      nextAction: { type: 'INPUT', questionIds: ['Q-marriage-plan'] },
    },
  },
  {
    trackId: 'track-priority-student',
    applicantType: 'STUDENT',
    supplyClass: 'PRIORITY',
    idStatus: 'NO_MATCH',
    result: 'INELIGIBLE',
    rank: { state: 'NONE', value: null },
    allocation: null,
    eligibleUnitCount: 0,
    totalUnitCount: 1,
    isMyTrack: false,
    evaluationId: 'eval-priority-student',
    trackResult: {
      ...NO_BLOCKING,
      blockingConditions: [
        {
          conditionId: 'R-student-status',
          itemCode: 'STUDENT',
          subjectLabel: '대학생 신청자',
          sourceLabel: '대학에 재학 중이거나 휴학 중인 사람',
          target: 'SELF',
          comparison: {
            field: 'study_work_status',
            aggregate: null,
            threshold: {
              op: 'in',
              value: ['UNIVERSITY', 'UNIVERSITY_LEAVE'],
              unit: null,
              ref: null,
            },
            userValue: 'EMPLOYED',
            baseDate: { kind: 'NOTICE_DATE', date: '2026-10-02' },
          },
        },
      ],
    },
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
  ready: { label: '처음 방문', analysis: READY_ANALYSIS },
  myTrack: {
    label: '내 유형 지정됨',
    analysis: {
      ...READY_ANALYSIS,
      defaultTrack: { trackId: 'track-priority-youth', source: 'MY_TRACK' },
      tracks: READY_TRACKS.map((track) => ({
        ...track,
        isMyTrack: track.trackId === 'track-priority-youth',
      })),
    },
  },
  trackRemoved: {
    // 정정 공고에서 내가 고른 '우선공급 · 청년'이 빠졌다. 내 유형 지정이 풀려 기본 경로로 온다.
    label: '내 유형 없어짐',
    analysis: {
      ...READY_ANALYSIS,
      defaultTrack: { trackId: 'track-general-youth', source: 'FIRST_MATCH' },
      tracks: READY_TRACKS.filter((track) => track.trackId !== 'track-priority-youth'),
    },
  },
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

/**
 * 정정으로 없어진 내 유형의 이름. A1에 이 칸이 없어 목 데이터로만 둔다.
 * TODO(백엔드 질문): 없어진 내 경로를 알려 주는 칸이 생기면 그 값으로 바꾼다.
 */
export const mockRemovedMyTrackNames: Partial<Record<MockAnalysisScenarioKey, string>> = {
  trackRemoved: '우선공급 · 청년',
};

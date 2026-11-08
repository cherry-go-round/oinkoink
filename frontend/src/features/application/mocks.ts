// B2 mock. Figma 07 신청 관리 목록(`983:1606`·`983:1731`) 예시를 옮겼다.
// 첫 진행 중 기록(mock-record-1)은 신청 기록 등록(applicationRecord)의 중복 확인이 쓰는 기록이라 id·공고를 바꾸지 않는다.

import { ApiError } from '@/api/apiError';

import type {
  ApplicationScope,
  HousingApplicationListItemResponse,
  HousingApplicationListResponse,
} from './types';

/** mock 기준 시각. 서류 제출 마감(10.30)이 D-7이 되도록 맞췄다. */
const MOCK_AS_OF = '2026-10-23T09:30:00+09:00';

const JUDGED_RANK_2 = {
  assessmentState: 'JUDGED',
  failureReason: null,
  rank: { state: 'RANKED', value: 2 },
} as const;

const ACTIVE_ITEMS: HousingApplicationListItemResponse[] = [
  {
    applicationId: 'mock-record-1',
    noticeId: 'mock-record-seoul',
    agency: 'LH',
    noticeTitle: '제주 청년 매입임대',
    corrected: false,
    statusFlow: 'STANDARD',
    completed: false,
    status: 'DOCUMENT_TARGET',
    terminationReason: null,
    statusRecordedAt: '2026-10-25T09:30:00+09:00',
    applicantType: 'YOUTH',
    supplyClass: 'GENERAL',
    priorityCategory: null,
    assessment: JUDGED_RANK_2,
    nextSchedule: {
      event: 'DOC_SUBMIT',
      point: 'END',
      sourceLabel: '서류 제출',
      dateStatus: 'FIXED',
      date: '2026-10-30',
      time: null,
    },
    multipleApplicationNotice: '서류를 내면 12.14 발표까지 다른 매입임대 공고에 신청할 수 없어요',
    documentProgress: { prepared: 2, total: 8 },
  },
  {
    applicationId: 'mock-application-housing-search',
    noticeId: 'mock-notice-youth-jeonse',
    agency: 'LH',
    noticeTitle: '청년 전세임대',
    corrected: false,
    statusFlow: 'HOUSING_SEARCH',
    completed: false,
    status: 'HOUSING_SELECTED',
    terminationReason: null,
    statusRecordedAt: '2026-10-18T10:00:00+09:00',
    applicantType: 'YOUTH',
    supplyClass: null,
    priorityCategory: { answerState: 'ANSWERED', rank: 1 },
    assessment: null,
    nextSchedule: null,
  },
  {
    applicationId: 'mock-application-reserve',
    noticeId: 'mock-notice-happy-a',
    agency: 'LH',
    noticeTitle: '행복주택 A',
    corrected: false,
    statusFlow: 'STANDARD',
    completed: false,
    status: 'RESERVE',
    terminationReason: null,
    statusRecordedAt: '2026-10-11T10:00:00+09:00',
    applicantType: 'YOUTH',
    supplyClass: 'GENERAL',
    priorityCategory: null,
    assessment: null,
    nextSchedule: {
      event: 'CONTRACT',
      point: null,
      sourceLabel: '계약',
      dateStatus: 'TBD',
      date: null,
      time: null,
    },
    multipleApplicationNotice: '같은 행복주택의 다른 공고에서 예비로 선정되면 이 지위가 없어져요',
  },
  {
    applicationId: 'mock-application-unknown',
    noticeId: 'mock-notice-gyeonggi-2',
    agency: 'LH',
    noticeTitle: '경기 청년 매입임대 2차',
    corrected: false,
    statusFlow: 'STANDARD',
    completed: false,
    status: 'UNKNOWN',
    terminationReason: null,
    statusRecordedAt: '2026-10-05T10:00:00+09:00',
    applicantType: 'YOUTH',
    supplyClass: 'GENERAL',
    priorityCategory: { answerState: 'UNKNOWN' },
    assessment: null,
    nextSchedule: {
      event: 'DOC_TARGET_ANNOUNCE',
      point: null,
      sourceLabel: '서류제출 대상자 발표',
      dateStatus: 'INDIVIDUAL_NOTICE',
      date: null,
      time: null,
    },
  },
  {
    applicationId: 'mock-application-manual',
    noticeId: null,
    agency: null,
    noticeTitle: '제주 청년 매입임대 2차',
    corrected: false,
    statusFlow: null,
    completed: false,
    status: 'SUBMITTED',
    terminationReason: null,
    statusRecordedAt: '2026-10-02T10:00:00+09:00',
    applicantType: null,
    supplyClass: null,
    priorityCategory: null,
    assessment: null,
    nextSchedule: null,
  },
];

const CLOSED_ITEMS: HousingApplicationListItemResponse[] = [
  {
    applicationId: 'mock-application-contracted',
    noticeId: 'mock-notice-daegu',
    agency: 'LH',
    noticeTitle: '대구 청년 매입임대',
    corrected: false,
    statusFlow: 'STANDARD',
    completed: true,
    status: 'CONTRACTED',
    terminationReason: null,
    statusRecordedAt: '2026-09-02T10:00:00+09:00',
    applicantType: 'YOUTH',
    supplyClass: 'GENERAL',
    priorityCategory: null,
    assessment: null,
    nextSchedule: null,
  },
  {
    applicationId: 'mock-application-not-selected',
    noticeId: 'mock-notice-busan',
    agency: 'LH',
    noticeTitle: '부산 행복주택',
    corrected: false,
    statusFlow: 'STANDARD',
    completed: true,
    status: 'SUBMITTED',
    terminationReason: 'NOT_SELECTED',
    statusRecordedAt: '2026-08-15T10:00:00+09:00',
    applicantType: 'STUDENT',
    supplyClass: 'GENERAL',
    priorityCategory: null,
    assessment: null,
    nextSchedule: null,
  },
  {
    applicationId: 'mock-application-withdrawn',
    noticeId: 'mock-notice-gwangju',
    agency: 'LH',
    noticeTitle: '광주 매입임대',
    corrected: false,
    statusFlow: 'STANDARD',
    completed: true,
    status: 'SUBMITTED',
    terminationReason: 'WITHDRAWN',
    statusRecordedAt: '2026-07-30T10:00:00+09:00',
    applicantType: 'YOUTH',
    supplyClass: 'GENERAL',
    priorityCategory: null,
    assessment: null,
    nextSchedule: null,
  },
];

/** 개발용 시나리오. 화면의 개발용 칩으로 바꾼다. */
export const mockApplicationScenarios = {
  default: '기록 있음',
  empty: '기록 없음',
  error: '불러오기 실패',
} as const;

export type MockApplicationScenarioKey = keyof typeof mockApplicationScenarios;

let activeScenario: MockApplicationScenarioKey = 'default';

export function getMockApplicationScenario(): MockApplicationScenarioKey {
  return activeScenario;
}

export function setMockApplicationScenario(scenario: MockApplicationScenarioKey): void {
  activeScenario = scenario;
}

/** 진행 단계 수정이 고친 기록까지 담은 mock 저장소. 다시 불러와도 수정한 값이 남는다. */
let mockItems: HousingApplicationListItemResponse[] = [...ACTIVE_ITEMS, ...CLOSED_ITEMS];

/** B2. scope가 없으면 전체(진행 중 + 종료). */
export function findMockHousingApplications(
  scope: ApplicationScope | null,
): HousingApplicationListResponse {
  if (activeScenario === 'error') {
    throw new ApiError(0, 'NETWORK_ERROR', '인터넷에 연결되지 않았어요.');
  }
  if (activeScenario === 'empty') {
    return { asOf: MOCK_AS_OF, items: [] };
  }
  let items = mockItems;
  if (scope === 'ACTIVE') {
    items = mockItems.filter((item) => !item.completed);
  } else if (scope === 'CLOSED') {
    items = mockItems.filter((item) => item.completed);
  }
  return { asOf: MOCK_AS_OF, items };
}

/**
 * 진행 단계 수정을 mock 저장소에 남긴다. 종료로 바뀐 기록은 종료 목록 맨 앞에 온다.
 * TODO(S15P31A303-208): 신청 상태 변경(B4) mock 경로로 옮긴다.
 */
export function updateMockHousingApplication(
  applicationId: string,
  change: Partial<HousingApplicationListItemResponse>,
): void {
  const previous = mockItems.find((item) => item.applicationId === applicationId);
  if (!previous) {
    return;
  }
  const updated = { ...previous, ...change };
  const others = mockItems.filter((item) => item.applicationId !== applicationId);
  if (updated.completed && !previous.completed) {
    const activeItems = others.filter((item) => !item.completed);
    const closedItems = others.filter((item) => item.completed);
    mockItems = [...activeItems, updated, ...closedItems];
    return;
  }
  mockItems = mockItems.map((item) => (item.applicationId === applicationId ? updated : item));
}

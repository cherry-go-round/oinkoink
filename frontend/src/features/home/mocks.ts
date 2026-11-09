// 홈 화면 목 데이터. Figma '06 최종 Wireframes' 홈 섹션의 상태를 A20·A21·B1 응답 모양으로 옮겼다.
// mock 모드에서 api/mocks가 이 값으로 답하고, 실 API 모드에서는 쓰지 않는다.

import type { DateKey } from '@/utils/date';

import type { ApiQuery } from '@/api/client';

import type { AnnouncementSummary, HomeApplicationsResponse, HomeScheduleResponse } from './types';

/** Figma와 같은 주(2026.10.25–10.31)가 보이도록 오늘을 고정한다. */
export const MOCK_TODAY: DateKey = '2026-10-28';

/** A20 mock 응답. */
export const mockNoticeCounts: AnnouncementSummary = {
  upcomingCount: 5,
  openCount: 12,
  closedCount: 3,
};

const MOCK_AS_OF = '2026-10-28T09:30:00+09:00';

type MockScheduleEvent = HomeScheduleResponse['events'][number];

// mock 공고 키 → A21 noticeId·내 신청 여부. 내 신청은 신청 관리 mock(B2)의 공고와 같아야 「서류 준비하기」가 이어진다.
const MOCK_SCHEDULE_NOTICES: Record<string, { noticeId: string; isMyApplication: boolean }> = {
  'happy-a': { noticeId: 'mock-notice-happy-a', isMyApplication: true },
  jeju: { noticeId: 'mock-record-seoul', isMyApplication: true },
  wonjong: { noticeId: 'lh-wonjong-national-waitlist', isMyApplication: false },
  'lh-jeonse': { noticeId: 'lh-youth-jeonse', isMyApplication: false },
  gangseo: { noticeId: 'sh-gangseo-happy', isMyApplication: false },
};

const MOCK_SOURCE_LABELS: Record<string, string> = {
  APPLY: '접수',
  DOC_SUBMIT: '서류 제출',
  WINNER_ANNOUNCE: '당첨자 발표',
};

function createMockPoint(
  key: string,
  title: string,
  event: string,
  point: MockScheduleEvent['point'],
  [date, time]: [string, string | null],
): MockScheduleEvent {
  return {
    eventId: `${key}:${event}:${point ?? 'DAY'}`,
    date,
    time,
    event,
    point,
    sourceLabel: MOCK_SOURCE_LABELS[event],
    noticeTitle: title,
    ...MOCK_SCHEDULE_NOTICES[key],
  };
}

/** 기간 일정은 A21처럼 시작·끝 두 점으로 준다. */
function createMockPeriod(
  key: string,
  title: string,
  event: string,
  start: [string, string | null],
  end: [string, string | null],
): MockScheduleEvent[] {
  return [
    createMockPoint(key, title, event, 'START', start),
    createMockPoint(key, title, event, 'END', end),
  ];
}

function createMockSingle(
  key: string,
  title: string,
  event: string,
  date: string,
  time: string | null,
): MockScheduleEvent {
  return createMockPoint(key, title, event, null, [date, time]);
}

const mockScheduleEvents: HomeScheduleResponse['events'] = [
  {
    eventId: 'gh-happy:APPLY:START',
    date: '2026-10-21',
    time: '10:00',
    event: 'APPLY',
    point: 'START',
    sourceLabel: '접수',
    noticeId: 'gh-happy-waitlist-extra',
    noticeTitle: '경기행복주택',
    isMyApplication: false,
  },
  {
    eventId: 'gh-happy:APPLY:END',
    date: '2026-10-30',
    time: '17:00',
    event: 'APPLY',
    point: 'END',
    sourceLabel: '접수',
    noticeId: 'gh-happy-waitlist-extra',
    noticeTitle: '경기행복주택',
    isMyApplication: false,
  },
  // 11월은 일정 탭 Figma(07 `1699:3128`)와 같은 배치. 내 신청 공고 id는 신청 관리 mock(B2)과 맞췄다.
  ...createMockPeriod(
    'happy-a',
    '행복주택 A',
    'DOC_SUBMIT',
    ['2026-11-04', null],
    ['2026-11-10', null],
  ),
  createMockSingle('happy-a', '행복주택 A', 'WINNER_ANNOUNCE', '2026-11-20', '10:00'),
  ...createMockPeriod(
    'jeju',
    '제주 청년 매입임대',
    'DOC_SUBMIT',
    ['2026-11-12', '09:00'],
    ['2026-11-16', null],
  ),
  createMockSingle('jeju', '제주 청년 매입임대', 'WINNER_ANNOUNCE', '2026-11-27', null),
  ...createMockPeriod(
    'wonjong',
    '부천 원종 국민임대',
    'APPLY',
    ['2026-11-03', null],
    ['2026-11-06', null],
  ),
  ...createMockPeriod(
    'lh-jeonse',
    'LH 청년 전세임대',
    'APPLY',
    ['2026-11-09', null],
    ['2026-11-12', '18:00'],
  ),
  ...createMockPeriod(
    'gangseo',
    '서울 강서 행복주택',
    'APPLY',
    ['2026-11-18', null],
    ['2026-11-25', null],
  ),
];

/** A21 mock 응답. 요청 기간 안의 일정만 준다. */
export function findMockHomeSchedules(query: ApiQuery): HomeScheduleResponse {
  const from = String(query.from);
  const to = String(query.to);
  return {
    asOf: MOCK_AS_OF,
    from,
    to,
    events: mockScheduleEvents.filter((event) => event.date >= from && event.date <= to),
  };
}

type MockApplication = HomeApplicationsResponse['items'][number];

const complexApplication: MockApplication = {
  applicationId: 'application-lh-jeju',
  noticeId: 'lh-jeju-youth-purchase',
  agency: 'LH',
  noticeTitle: '제주 청년 매입임대',
  corrected: true,
  statusFlow: 'STANDARD',
  status: 'DOCUMENT_TARGET',
  applicantType: 'YOUTH',
  supplyClass: 'GENERAL',
  assessment: {
    assessmentState: 'JUDGED',
    failureReason: null,
    rank: { state: 'RANKED', value: 2 },
  },
  multipleApplicationNotice: { message: '서류 제출 시 다른 공고 신청이 제한될 수 있어요.' },
};

const searchApplication: MockApplication = {
  applicationId: 'application-lh-jeonse',
  noticeId: 'lh-youth-jeonse',
  agency: 'LH',
  noticeTitle: '청년 전세임대',
  corrected: false,
  statusFlow: 'HOUSING_SEARCH',
  status: 'HOUSING_SELECTED',
  applicantType: 'YOUTH',
  supplyClass: 'GENERAL',
  assessment: null,
  multipleApplicationNotice: null,
};

/** 공고를 연결하지 않고 직접 입력한 기록. statusFlow·assessment가 없고 기관은 입력한 글자다. */
const manualApplication: MockApplication = {
  applicationId: 'application-manual-sh',
  noticeId: null,
  agency: 'SH공사',
  noticeTitle: '서울 행복주택 직접 입력',
  corrected: false,
  statusFlow: null,
  status: 'DOCUMENT_TARGET',
  applicantType: null,
  supplyClass: null,
  assessment: null,
  multipleApplicationNotice: null,
};

const contractCompletedApplication: MockApplication = {
  ...complexApplication,
  status: 'CONTRACTED',
  multipleApplicationNotice: null,
};

export type MockScenarioKey =
  | 'inProgressComplex'
  | 'inProgressSearch'
  | 'inProgressManual'
  | 'contractCompleted'
  | 'noApplication';

/** 내 공고(B1) 시나리오. 기본 시나리오는 api/mocks 경로가 답하고, 나머지는 화면이 바로 쓴다. */
export const mockScenarios: Record<
  MockScenarioKey,
  { label: string; response: HomeApplicationsResponse }
> = {
  inProgressComplex: {
    label: '진행 중 · 단지형',
    response: { asOf: MOCK_AS_OF, items: [complexApplication] },
  },
  inProgressSearch: {
    label: '진행 중 · 물색형',
    response: { asOf: MOCK_AS_OF, items: [searchApplication] },
  },
  inProgressManual: {
    label: '진행 중 · 직접 입력',
    response: { asOf: MOCK_AS_OF, items: [manualApplication] },
  },
  contractCompleted: {
    label: '계약 완료',
    response: { asOf: MOCK_AS_OF, items: [contractCompletedApplication] },
  },
  noApplication: {
    label: '신청 없음',
    response: { asOf: MOCK_AS_OF, items: [] },
  },
};

export const DEFAULT_MOCK_SCENARIO: MockScenarioKey = 'inProgressComplex';

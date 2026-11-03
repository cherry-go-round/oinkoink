// 홈 화면 목 데이터. Figma '06 최종 Wireframes' 홈 섹션의 상태를 A20~A22 응답 모양으로 옮겼다.
// mock 모드에서 api/mocks가 이 값으로 답하고, 실 API 모드에서는 쓰지 않는다.

import type { DateKey } from '@/utils/date';

import type { ApiQuery } from '@/api/client';

import type {
  AnnouncementSummary,
  HomeApplicationsResponse,
  HomeScheduleResponse,
  InterestRegion,
  RegionOption,
} from './types';

/** Figma와 같은 주(2026.10.25–10.31)가 보이도록 오늘을 고정한다. */
export const MOCK_TODAY: DateKey = '2026-10-28';

// 관심 지역 선택 시트의 시·도 목록. 경기 시·군은 Figma(`305:75`)에 그려진 순서를 따른다.
// TODO: 지역 목록 API가 생기면 응답으로 바꾼다. 지금은 서울·경기만 시·군·구가 있다.
export const regionOptions: RegionOption[] = [
  { province: '전국', districts: [] },
  {
    province: '서울',
    districts: [
      '강남구',
      '강동구',
      '강북구',
      '강서구',
      '관악구',
      '광진구',
      '구로구',
      '금천구',
      '노원구',
      '도봉구',
      '동대문구',
      '동작구',
      '마포구',
      '서대문구',
      '서초구',
      '성동구',
      '성북구',
      '송파구',
      '양천구',
      '영등포구',
      '용산구',
      '은평구',
      '종로구',
      '중구',
      '중랑구',
    ],
  },
  {
    province: '경기',
    districts: [
      '수원시',
      '성남시',
      '고양시',
      '용인시',
      '구리시',
      '남양주시',
      '하남시',
      '의정부시',
      '부천시',
      '화성시',
      '평택시',
      '안양시',
      '시흥시',
      '파주시',
      '김포시',
      '광명시',
      '군포시',
      '광주시',
      '이천시',
      '오산시',
      '안성시',
      '의왕시',
      '양주시',
      '포천시',
      '여주시',
      '동두천시',
      '과천시',
      '양평군',
      '가평군',
      '연천군',
    ],
  },
  ...[
    '인천',
    '부산',
    '대구',
    '광주',
    '대전',
    '울산',
    '세종',
    '강원',
    '충북',
    '충남',
    '전북',
    '전남',
    '경북',
    '경남',
    '제주',
  ].map((province) => ({ province, districts: [] })),
];

/** 처음 관심 지역. TODO(S15P31A303-354): 기기에 저장한 관심 지역을 불러온다. */
export const initialInterestRegions: InterestRegion[] = [
  { province: '서울', district: null },
  { province: '경기', district: '구리시' },
];

/** A20 mock 응답. */
export const mockNoticeCounts: AnnouncementSummary = { upcomingCount: 5, openCount: 12 };

const MOCK_AS_OF = '2026-10-28T09:30:00+09:00';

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
  {
    eventId: 'sh-youth:APPLY:START',
    date: '2026-11-03',
    time: null,
    event: 'APPLY',
    point: 'START',
    sourceLabel: '접수',
    noticeId: 'sh-youth-purchase-waitlist',
    noticeTitle: '서울 청년 매입임대',
    isMyApplication: false,
  },
  {
    eventId: 'lh-jeju:DOC_SUBMIT:END',
    date: '2026-11-05',
    time: null,
    event: 'DOC_SUBMIT',
    point: 'END',
    sourceLabel: '서류 제출',
    noticeId: 'lh-jeju-youth-purchase',
    noticeTitle: '제주 청년 매입임대',
    isMyApplication: true,
  },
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
  nextSchedule: {
    event: 'DOC_SUBMIT',
    point: 'END',
    sourceLabel: '서류 제출',
    dateStatus: 'FIXED',
    date: '2026-10-30',
    time: null,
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
  nextSchedule: null,
  multipleApplicationNotice: null,
};

const waitlistApplication: MockApplication = {
  applicationId: 'application-lh-permanent',
  noticeId: null,
  agency: 'LH',
  noticeTitle: '영구임대 대기자 모집',
  corrected: false,
  statusFlow: 'WAITLIST',
  status: 'AWAITING_OCCUPANCY',
  applicantType: null,
  supplyClass: null,
  assessment: null,
  nextSchedule: null,
  multipleApplicationNotice: null,
};

const contractCompletedApplication: MockApplication = {
  ...complexApplication,
  status: 'CONTRACTED',
  nextSchedule: null,
  multipleApplicationNotice: null,
};

export type MockScenarioKey =
  | 'inProgressComplex'
  | 'inProgressSearch'
  | 'inProgressWaitlist'
  | 'contractCompleted'
  | 'noApplication';

/** 내 공고(A22) 시나리오. 기본 시나리오는 api/mocks 경로가 답하고, 나머지는 화면이 바로 쓴다. */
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
  inProgressWaitlist: {
    label: '진행 중 · 대기자',
    response: { asOf: MOCK_AS_OF, items: [waitlistApplication] },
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

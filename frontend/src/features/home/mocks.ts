// 홈 화면 목 데이터. Figma '06 최종 Wireframes' 홈 섹션의 상태를 시나리오로 옮겼다.
// API를 연결하면 이 파일 대신 응답을 쓴다.

import type { DateKey } from '@/utils/date';

import type { HomeData, MyApplication, ProgressOption, RegionOption, ScheduleEvent } from './types';

/** Figma와 같은 주(2026.10.25–10.31)가 보이도록 오늘을 고정한다. */
export const MOCK_TODAY: DateKey = '2026-10-28';

const COMPLEX_STEPS = ['신청 완료', '서류제출 대상', '당첨·예비', '계약 완료'];
const SEARCH_STEPS = ['신청 완료', '입주대상자 선정', '계약 완료'];
const WAITLIST_STEPS = ['신청 완료', '입주 대기', '계약 완료'];

// Figma 진행 단계 수정 팝오버(`325:92`·`325:124`·`325:156`)의 선택지.
const COMPLEX_PROGRESS_OPTIONS: ProgressOption[] = [
  { key: 'applied', label: '신청 완료', stepIndex: 0 },
  { key: 'documentTarget', label: '서류제출 대상', stepIndex: 1 },
  { key: 'winner', label: '당첨', stepIndex: 2 },
  { key: 'reserve', label: '예비입주자', stepIndex: 2 },
  { key: 'contractCompleted', label: '계약 완료', stepIndex: 3 },
];
const SEARCH_PROGRESS_OPTIONS: ProgressOption[] = [
  { key: 'applied', label: '신청 완료', stepIndex: 0 },
  { key: 'tenantSelected', label: '입주대상자 선정', stepIndex: 1 },
  { key: 'contractCompleted', label: '계약 완료', stepIndex: 2 },
];
const WAITLIST_PROGRESS_OPTIONS: ProgressOption[] = [
  { key: 'applied', label: '신청 완료', stepIndex: 0 },
  { key: 'waiting', label: '입주 대기', stepIndex: 1 },
  { key: 'contractCompleted', label: '계약 완료', stepIndex: 2 },
];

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

const scheduleEvents: ScheduleEvent[] = [
  {
    id: 'schedule-1',
    date: '2026-10-21',
    label: '접수 시작',
    announcementId: 'announcement-gh-happy',
    announcementTitle: '경기행복주택',
    isScrapped: true,
  },
  {
    id: 'schedule-2',
    date: '2026-10-30',
    label: '접수 마감',
    announcementId: 'announcement-gh-happy',
    announcementTitle: '경기행복주택',
    isScrapped: true,
  },
  {
    id: 'schedule-3',
    date: '2026-11-03',
    label: '접수 시작',
    announcementId: 'announcement-sh-youth',
    announcementTitle: '서울 청년 매입임대',
    isScrapped: false,
  },
  {
    id: 'schedule-4',
    date: '2026-11-05',
    label: '서류 제출 마감',
    announcementId: 'announcement-lh-jeju',
    announcementTitle: '제주 청년 매입임대',
    isScrapped: true,
  },
];

const complexApplication: MyApplication = {
  id: 'application-lh-jeju',
  announcementId: 'announcement-lh-jeju',
  agency: 'LH',
  announcementTitle: '제주 청년 매입임대',
  supplyType: 'complex',
  summary: '청년 · 일반공급 · 예상 2순위',
  steps: COMPLEX_STEPS,
  progressOptions: COMPLEX_PROGRESS_OPTIONS,
  progressKey: 'documentTarget',
  nextSchedule: { type: 'dated', label: '서류 제출 마감', date: '2026-10-30' },
  isCorrected: true,
  duplicateNotice: { message: '서류 제출 시 다른 공고 신청이 제한될 수 있어요.' },
};

const searchApplication: MyApplication = {
  id: 'application-lh-jeonse',
  announcementId: 'announcement-lh-jeonse',
  agency: 'LH',
  announcementTitle: '청년 전세임대',
  supplyType: 'search',
  summary: '입주대상자 선정 · 주택 물색 단계',
  steps: SEARCH_STEPS,
  progressOptions: SEARCH_PROGRESS_OPTIONS,
  progressKey: 'tenantSelected',
  nextSchedule: { type: 'message', message: '주택을 찾고 계약을 준비해요' },
  isCorrected: false,
  duplicateNotice: null,
};

const waitlistApplication: MyApplication = {
  id: 'application-lh-permanent',
  announcementId: 'announcement-lh-permanent',
  agency: 'LH',
  announcementTitle: '영구임대 대기자 모집',
  supplyType: 'waitlist',
  summary: '입주 대기 · 계약 안내 전',
  steps: WAITLIST_STEPS,
  progressOptions: WAITLIST_PROGRESS_OPTIONS,
  progressKey: 'waiting',
  nextSchedule: { type: 'message', message: '계약 일정은 개별 안내예요' },
  isCorrected: false,
  duplicateNotice: null,
};

const contractCompletedApplication: MyApplication = {
  ...complexApplication,
  progressKey: 'contractCompleted',
  nextSchedule: null,
};

const baseHomeData: Omit<HomeData, 'myApplications'> = {
  interestRegions: [
    { province: '서울', district: null },
    { province: '경기', district: '구리시' },
  ],
  announcementSummary: {
    beforeReceiptCount: 5,
    receivingCount: 12,
    supplyPlanCount: 3,
    supplyPlanBaseMonth: 10,
  },
  scheduleEvents,
};

export type MockScenarioKey =
  | 'inProgressComplex'
  | 'inProgressSearch'
  | 'inProgressWaitlist'
  | 'contractCompleted'
  | 'noApplication';

export const mockScenarios: Record<MockScenarioKey, { label: string; data: HomeData }> = {
  inProgressComplex: {
    label: '진행 중 · 단지형',
    data: { ...baseHomeData, myApplications: [complexApplication] },
  },
  inProgressSearch: {
    label: '진행 중 · 물색형',
    data: { ...baseHomeData, myApplications: [searchApplication] },
  },
  inProgressWaitlist: {
    label: '진행 중 · 대기자',
    data: { ...baseHomeData, myApplications: [waitlistApplication] },
  },
  contractCompleted: {
    label: '계약 완료',
    data: { ...baseHomeData, myApplications: [contractCompletedApplication] },
  },
  noApplication: {
    label: '신청 없음',
    data: { ...baseHomeData, myApplications: [] },
  },
};

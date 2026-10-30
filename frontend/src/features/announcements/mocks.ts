// 공고 목록 목 데이터. Figma '06 최종 Wireframes' 공고 목록 모음(`349:109`)의 카드를 옮겼다.
// 배지·D-day는 오늘을 2026-10-28로 두고 미리 계산한 값이다(홈 목 데이터와 같은 날).
// API를 연결하면 이 파일 대신 응답을 쓴다.

import type { AnnouncementFilters, AnnouncementListItem } from './types';

/**
 * 처음 관심 지역. Figma 칩은 '서울 외 1'이지만 카드에 경기 여러 시가 나오므로 경기 전체로 둔다.
 * TODO: 관심 지역 저장 위치가 정해지면(백엔드 질문 5) 저장된 값을 불러온다.
 */
export const initialFilters: AnnouncementFilters = {
  regions: [
    { province: '서울', district: null },
    { province: '경기', district: null },
  ],
  applicantTypes: [],
  supplyTypes: [],
  agencies: [],
};

export const mockAnnouncements: AnnouncementListItem[] = [
  // 접수 전 (`354:109`)
  {
    id: 'sh-gangseo-happy',
    title: '서울 강서 행복주택 입주자 모집 공고',
    agency: 'SH',
    regionSummary: '서울 강서구 외 2곳',
    receiptSchedule: { kind: 'period', startDate: '2026-10-29', endDate: '2026-10-31' },
    badges: [{ kind: 'receiptStartsTomorrow' }],
    statusTab: 'beforeReceipt',
    regions: [
      { province: '서울', district: '강서구' },
      { province: '서울', district: '양천구' },
      { province: '서울', district: '구로구' },
    ],
    applicantTypes: ['YOUTH', 'STUDENT', 'NEWLYWED'],
    supplyType: 'HAPPY',
  },
  {
    id: 'gh-dasan-happy',
    title: '남양주 다산 행복주택 입주자 모집 공고',
    agency: 'GH',
    regionSummary: '경기 남양주시',
    receiptSchedule: { kind: 'period', startDate: '2026-11-05', endDate: '2026-11-07' },
    badges: [{ kind: 'receiptStartsIn', days: 8 }],
    statusTab: 'beforeReceipt',
    regions: [{ province: '경기', district: '남양주시' }],
    applicantTypes: ['YOUTH', 'NEWLYWED', 'ELDERLY'],
    supplyType: 'HAPPY',
  },
  {
    id: 'lh-integrated-waitlist',
    title: '26년 통합공공임대주택 예비입주자 모집 공고',
    agency: 'LH',
    regionSummary: '경기 고양시 외 3곳',
    receiptSchedule: { kind: 'variesByType' },
    badges: [],
    statusTab: 'beforeReceipt',
    regions: [
      { province: '경기', district: '고양시' },
      { province: '경기', district: '파주시' },
      { province: '경기', district: '김포시' },
      { province: '서울', district: '은평구' },
    ],
    applicantTypes: ['YOUTH', 'NEWLYWED', 'SINGLE_PARENT', 'ELDERLY'],
    supplyType: 'INTEGRATED',
  },

  // 접수 중 (`354:240`)
  {
    id: 'gh-happy-waitlist-extra',
    title: '26년 하반기 경기행복주택 예비입주자 추가 모집 공고',
    agency: 'GH',
    regionSummary: '경기 수원시 외 3곳',
    receiptSchedule: { kind: 'period', startDate: '2026-10-26', endDate: '2026-10-28' },
    badges: [{ kind: 'closesToday', time: '17:00' }],
    statusTab: 'receiving',
    regions: [
      { province: '경기', district: '수원시' },
      { province: '경기', district: '화성시' },
      { province: '경기', district: '용인시' },
      { province: '경기', district: '성남시' },
    ],
    applicantTypes: ['YOUTH', 'STUDENT', 'NEWLYWED', 'ELDERLY'],
    supplyType: 'HAPPY',
  },
  {
    id: 'sh-youth-purchase-waitlist',
    title: '서울지역 청년 매입임대 예비입주자 모집 공고',
    agency: 'SH',
    regionSummary: '서울 마포구 외 1곳',
    receiptSchedule: { kind: 'period', startDate: '2026-10-25', endDate: '2026-10-30' },
    badges: [{ kind: 'closesIn', days: 2 }],
    statusTab: 'receiving',
    regions: [
      { province: '서울', district: '마포구' },
      { province: '서울', district: '서대문구' },
    ],
    applicantTypes: ['YOUTH'],
    supplyType: 'PURCHASE',
  },
  {
    id: 'lh-youth-jeonse',
    title: '26년 청년 전세임대 입주자 모집 공고',
    agency: 'LH',
    regionSummary: '전국',
    receiptSchedule: { kind: 'period', startDate: '2026-10-27', endDate: '2026-11-02' },
    badges: [{ kind: 'closesIn', days: 5 }],
    statusTab: 'receiving',
    regions: [{ province: '전국', district: null }],
    applicantTypes: ['YOUTH', 'STUDENT'],
    supplyType: 'JEONSE_LEASE',
  },
  // Jira 완료 기준 '민수가 제주 청년매입 카드를 찾아 02로 감'용. 관심 지역을 전국으로 바꾸면 보인다.
  {
    id: 'lh-jeju-youth-purchase',
    title: '제주 청년 매입임대주택 입주자 모집 공고',
    agency: 'LH',
    regionSummary: '제주 제주시 외 1곳',
    receiptSchedule: { kind: 'period', startDate: '2026-10-27', endDate: '2026-11-04' },
    badges: [{ kind: 'closesIn', days: 7 }, { kind: 'corrected' }],
    statusTab: 'receiving',
    regions: [
      { province: '제주', district: '제주시' },
      { province: '제주', district: '서귀포시' },
    ],
    applicantTypes: ['YOUTH'],
    supplyType: 'PURCHASE',
  },

  // 마감 (`354:372`)
  {
    id: 'lh-gamil-happy-waitlist',
    title: '하남 감일 행복주택 예비입주자 모집 공고',
    agency: 'LH',
    regionSummary: '경기 하남시',
    receiptSchedule: { kind: 'period', startDate: '2026-10-20', endDate: '2026-10-25' },
    badges: [],
    statusTab: 'closed',
    regions: [{ province: '경기', district: '하남시' }],
    applicantTypes: ['YOUTH', 'NEWLYWED'],
    supplyType: 'HAPPY',
  },
  {
    id: 'sh-seongbuk-purchase',
    title: '서울 성북 매입임대주택 입주자 모집 공고',
    agency: 'SH',
    regionSummary: '서울 성북구 외 2곳',
    receiptSchedule: { kind: 'period', startDate: '2026-10-15', endDate: '2026-10-22' },
    badges: [{ kind: 'canceled' }],
    statusTab: 'closed',
    regions: [
      { province: '서울', district: '성북구' },
      { province: '서울', district: '강북구' },
      { province: '서울', district: '도봉구' },
    ],
    applicantTypes: ['YOUTH', 'NEWLYWED', 'SINGLE_PARENT'],
    supplyType: 'PURCHASE',
  },
  {
    id: 'lh-wonjong-national-waitlist',
    title: '부천 원종 국민임대 예비입주자 모집 공고',
    agency: 'LH',
    regionSummary: '경기 부천시',
    receiptSchedule: { kind: 'period', startDate: '2026-10-10', endDate: '2026-10-17' },
    badges: [],
    statusTab: 'closed',
    regions: [{ province: '경기', district: '부천시' }],
    applicantTypes: ['NEWLYWED', 'ELDERLY'],
    supplyType: 'NATIONAL',
  },
];

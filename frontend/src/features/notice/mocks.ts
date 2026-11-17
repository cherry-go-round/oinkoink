// 공고 목록 목 데이터. Figma '06 최종 Wireframes' 공고 목록 모음(`349:109`)의 카드를 A11 응답 모양으로 옮겼다.
// 기준 시각은 2026-10-28 09:30(홈 목 데이터와 같은 날). 배지는 화면이 이 시각으로 계산한다.
// mock 모드에서 api/mocks가 아래 함수로 A11·A13 응답을 만든다. 서버(S15P31A303-353)가 생기면 쓰지 않는다.

import type { ApiQuery } from '@/api/client';
import type { DateKey } from '@/utils/date';
import { NATIONWIDE } from '@/utils/region/region';
import { findRegionByCode } from '@/utils/region/regionData';
import type { InterestRegion } from '@/utils/region/types';

import type {
  AgencyCode,
  NoticeFilters,
  ApplicantTypeCode,
  NoticeCountResponse,
  NoticeListItem,
  NoticeListResponse,
  NoticeReceipt,
  ReceiptRound,
  ReceiptStatus,
  SupplyDisplayType,
} from './types';

export const MOCK_AS_OF = '2026-10-28T09:30:00+09:00';

/** 한 쪽 최대 카드 수(계약). api.ts를 가져오면 client ↔ mock 순환 참조가 생겨 따로 둔다. */
const MAX_PAGE_SIZE = 20;

/** 처음 필터. 지역은 화면이 기기에 저장된 관심 지역으로 채운다. */
export const initialFilters: NoticeFilters = {
  regions: [],
  applicantTypes: [],
  supplyTypes: [],
  agencies: [],
};

/** 목 공고 하나. 서버처럼 지역으로 거르려고 모집 지역 전체를 같이 둔다. */
interface MockNotice {
  item: NoticeListItem;
  regions: InterestRegion[];
}

interface MockNoticeInput {
  noticeId: string;
  title: string;
  agency: AgencyCode;
  displayType: SupplyDisplayType;
  supplyTypeName: string;
  regions: InterestRegion[];
  receipt: NoticeReceipt;
  applicantTypes: ApplicantTypeCode[];
  totalUnits: number | null;
  canceled?: boolean;
  corrected?: boolean;
  firstComeFirstServed?: boolean;
}

function fixedReceipt(
  status: ReceiptStatus,
  start: DateKey,
  end: DateKey,
  times: { start?: string; end?: string } = {},
  rounds: ReceiptRound[] = [],
): NoticeReceipt {
  return {
    status,
    dateStatus: 'FIXED',
    start: { date: start, time: times.start ?? null },
    end: { date: end, time: times.end ?? null },
    rolling: false,
    rounds,
  };
}

function createMockNotice({
  regions,
  canceled = false,
  corrected = false,
  firstComeFirstServed = false,
  ...fields
}: MockNoticeInput): MockNotice {
  const [first] = regions;
  const nationwide = first?.province === NATIONWIDE;
  return {
    regions,
    item: {
      ...fields,
      region: {
        nationwide,
        first: nationwide ? null : (first ?? null),
        otherCount: nationwide ? 0 : regions.length - 1,
      },
      firstComeFirstServed,
      canceled,
      corrected,
      // 스크랩 상태는 목록을 줄 때 mockBookmarkedNoticeIds로 채운다(-778).
      bookmarked: false,
      // 판정 배지는 화면에서 아직 쓰지 않는다. 운영 DB처럼 프로필 없음 상태로 둔다.
      assessment: {
        assessmentState: 'NOT_EVALUATED',
        failureReason: null,
        result: null,
        bestRank: null,
        eligibleUnitCount: null,
        totalUnitCount: null,
      },
    },
  };
}

const FIGMA_NOTICES: MockNotice[] = [
  // 접수 전 (`354:109`)
  createMockNotice({
    noticeId: 'sh-gangseo-happy',
    title: '서울 강서 행복주택 입주자 모집 공고',
    agency: 'SH',
    displayType: 'HAPPY',
    supplyTypeName: '행복주택',
    regions: [
      { province: '서울', district: '강서구' },
      { province: '서울', district: '양천구' },
      { province: '서울', district: '구로구' },
    ],
    receipt: fixedReceipt('UPCOMING', '2026-10-29', '2026-10-31'),
    applicantTypes: ['YOUTH', 'STUDENT', 'NEWLYWED'],
    totalUnits: 412,
  }),
  createMockNotice({
    noticeId: 'gh-dasan-happy',
    title: '남양주 다산 행복주택 입주자 모집 공고',
    agency: 'GH',
    displayType: 'HAPPY',
    supplyTypeName: '경기행복주택',
    regions: [{ province: '경기', district: '남양주시' }],
    receipt: fixedReceipt('UPCOMING', '2026-11-05', '2026-11-07'),
    applicantTypes: ['YOUTH', 'NEWLYWED', 'ELDERLY'],
    totalUnits: 120,
  }),
  createMockNotice({
    noticeId: 'lh-integrated-waitlist',
    title: '26년 통합공공임대주택 예비입주자 모집 공고',
    agency: 'LH',
    displayType: 'INTEGRATED',
    supplyTypeName: '통합공공임대',
    regions: [
      { province: '경기', district: '고양시' },
      { province: '경기', district: '파주시' },
      { province: '경기', district: '김포시' },
      { province: '서울', district: '은평구' },
    ],
    // 신청자 유형·순위별로 접수일이 다른 공고
    receipt: fixedReceipt('UPCOMING', '2026-11-03', '2026-11-06', {}, [
      {
        applyTrackId: 'track-priority-1',
        sourceLabel: '1순위 접수',
        start: { date: '2026-11-03' },
        end: { date: '2026-11-04' },
        status: 'UPCOMING',
      },
      {
        applyTrackId: 'track-priority-2',
        sourceLabel: '2순위 접수',
        start: { date: '2026-11-05' },
        end: { date: '2026-11-06' },
        status: 'UPCOMING',
      },
    ]),
    applicantTypes: ['YOUTH', 'NEWLYWED', 'SINGLE_PARENT', 'ELDERLY'],
    totalUnits: null,
  }),

  // 접수 중 (`354:240`)
  createMockNotice({
    noticeId: 'gh-happy-waitlist-extra',
    title: '26년 하반기 경기행복주택 예비입주자 추가 모집 공고',
    agency: 'GH',
    displayType: 'HAPPY',
    supplyTypeName: '경기행복주택',
    regions: [
      { province: '경기', district: '수원시' },
      { province: '경기', district: '화성시' },
      { province: '경기', district: '용인시' },
      { province: '경기', district: '성남시' },
    ],
    receipt: fixedReceipt('OPEN', '2026-10-26', '2026-10-28', { start: '10:00', end: '17:00' }),
    applicantTypes: ['YOUTH', 'STUDENT', 'NEWLYWED', 'ELDERLY'],
    totalUnits: 2244,
  }),
  createMockNotice({
    noticeId: 'sh-youth-purchase-waitlist',
    title: '서울지역 청년 매입임대 예비입주자 모집 공고',
    agency: 'SH',
    displayType: 'PURCHASE',
    supplyTypeName: '매입임대',
    regions: [
      { province: '서울', district: '마포구' },
      { province: '서울', district: '서대문구' },
    ],
    receipt: fixedReceipt('OPEN', '2026-10-25', '2026-10-30'),
    applicantTypes: ['YOUTH'],
    totalUnits: 86,
    // 카드 「선착순」 칩(-706)을 보기 위한 예
    firstComeFirstServed: true,
  }),
  createMockNotice({
    noticeId: 'lh-youth-jeonse',
    title: '26년 청년 전세임대 입주자 모집 공고',
    agency: 'LH',
    displayType: 'JEONSE_LEASE',
    supplyTypeName: '청년전세임대',
    regions: [{ province: NATIONWIDE, district: null }],
    receipt: fixedReceipt('OPEN', '2026-10-27', '2026-11-02'),
    applicantTypes: ['YOUTH', 'STUDENT'],
    totalUnits: null,
  }),
  // Jira 완료 기준 '민수가 제주 청년매입 카드를 찾아 02로 감'용. 관심 지역을 전국으로 바꾸면 보인다.
  createMockNotice({
    noticeId: 'lh-jeju-youth-purchase',
    title: '제주 청년 매입임대주택 입주자 모집 공고',
    agency: 'LH',
    displayType: 'PURCHASE',
    supplyTypeName: '청년매입임대',
    regions: [
      { province: '제주', district: '제주시' },
      { province: '제주', district: '서귀포시' },
    ],
    receipt: fixedReceipt('OPEN', '2026-10-27', '2026-11-04', { start: '10:00', end: '17:00' }),
    applicantTypes: ['YOUTH'],
    totalUnits: 23,
    corrected: true,
  }),

  // 마감 (`354:372`)
  createMockNotice({
    noticeId: 'lh-gamil-happy-waitlist',
    title: '하남 감일 행복주택 예비입주자 모집 공고',
    agency: 'LH',
    displayType: 'HAPPY',
    supplyTypeName: '행복주택',
    regions: [{ province: '경기', district: '하남시' }],
    receipt: fixedReceipt('CLOSED', '2026-10-20', '2026-10-25'),
    applicantTypes: ['YOUTH', 'NEWLYWED'],
    totalUnits: 64,
  }),
  createMockNotice({
    noticeId: 'sh-seongbuk-purchase',
    title: '서울 성북 매입임대주택 입주자 모집 공고',
    agency: 'SH',
    displayType: 'PURCHASE',
    supplyTypeName: '매입임대',
    regions: [
      { province: '서울', district: '성북구' },
      { province: '서울', district: '강북구' },
      { province: '서울', district: '도봉구' },
    ],
    receipt: fixedReceipt('CLOSED', '2026-10-15', '2026-10-22'),
    applicantTypes: ['YOUTH', 'NEWLYWED', 'SINGLE_PARENT'],
    totalUnits: 45,
    canceled: true,
  }),
  createMockNotice({
    noticeId: 'lh-wonjong-national-waitlist',
    title: '부천 원종 국민임대 예비입주자 모집 공고',
    agency: 'LH',
    displayType: 'NATIONAL',
    supplyTypeName: '국민임대',
    regions: [{ province: '경기', district: '부천시' }],
    receipt: fixedReceipt('CLOSED', '2026-10-10', '2026-10-17'),
    applicantTypes: ['NEWLYWED', 'ELDERLY'],
    totalUnits: 300,
  }),
];

/** 다음 쪽 불러오기를 확인하려고 마감 탭에 20건을 더 둔다(마감 탭 23건 → 2쪽). Figma에는 없는 개발용 카드다. */
const PAGING_DISTRICTS = ['수원시', '고양시', '용인시', '성남시', '화성시', '안양시', '평택시'];
const PAGING_NOTICES: MockNotice[] = Array.from({ length: 20 }, (_, index) => {
  const district = PAGING_DISTRICTS[index % PAGING_DISTRICTS.length];
  const endDay = 16 - Math.floor(index / 2); // 10.16 ~ 10.07
  const end = `2026-10-${String(endDay).padStart(2, '0')}`;
  return createMockNotice({
    noticeId: `mock-closed-${index + 1}`,
    title: `${district.replace('시', '')} 행복주택 입주자 모집 공고 (개발용 ${index + 1})`,
    agency: index % 2 === 0 ? 'LH' : 'GH',
    displayType: 'HAPPY',
    supplyTypeName: '행복주택',
    regions: [{ province: '경기', district }],
    receipt: fixedReceipt('CLOSED', `2026-10-0${(endDay % 7) + 1}`, end),
    applicantTypes: ['YOUTH', 'NEWLYWED'],
    totalUnits: 50 + index * 10,
  });
});

const MOCK_NOTICES: MockNotice[] = [...FIGMA_NOTICES, ...PAGING_NOTICES];

/** mock 공고 제목. 중복신청 mock(B14)이 공고 유형을 비교할 때 쓴다. 목록에 없는 id면 null. */
export function findMockNoticeTitle(noticeId: string): string | null {
  return MOCK_NOTICES.find((notice) => notice.item.noticeId === noticeId)?.item.title ?? null;
}

/** 쿼리 값 하나를 목록으로. 같은 이름을 반복하면 배열로 온다. */
function toList(value: ApiQuery[string]): string[] {
  if (value === undefined) {
    return [];
  }
  return Array.isArray(value) ? [...value] : [String(value)];
}

/**
 * 관심 지역 코드('41000', '41310')와 모집 지역이 겹치는지. 목 공고는 이름만 있어서 사전에서 코드의 이름을 찾아 비교한다.
 * 전국 공고는 어느 지역에나 포함된다.
 */
function isRegionMatched(noticeRegions: InterestRegion[], regionCodes: string[]): boolean {
  if (regionCodes.length === 0) {
    return true;
  }
  const regions = regionCodes
    .map(findRegionByCode)
    .filter((region): region is InterestRegion => region !== undefined);
  return noticeRegions.some((noticeRegion) =>
    regions.some(({ province, district }) => {
      if (noticeRegion.province === NATIONWIDE) {
        return true;
      }
      if (noticeRegion.province !== province) {
        return false;
      }
      return (
        district === null || noticeRegion.district === null || noticeRegion.district === district
      );
    }),
  );
}

/** 선택이 비어 있으면 그 축은 거르지 않는다. 축 안은 OR, 축끼리는 AND. */
function isIncludedInSelection(selection: string[], value: string | null): boolean {
  return selection.length === 0 || (value !== null && selection.includes(value));
}

/** 계약의 고정 정렬: 접수 중 마감 임박순 → 접수 예정 시작 임박순 → 마감 최신순. */
const STATUS_ORDER: Record<ReceiptStatus, number> = { OPEN: 0, UPCOMING: 1, CLOSED: 2 };

function compareNotices(a: NoticeListItem, b: NoticeListItem): number {
  const statusDiff = STATUS_ORDER[a.receipt.status] - STATUS_ORDER[b.receipt.status];
  if (statusDiff !== 0) {
    return statusDiff;
  }
  const key = (notice: NoticeListItem) =>
    (notice.receipt.status === 'UPCOMING'
      ? notice.receipt.start?.date
      : notice.receipt.end?.date) ?? '9999-12-31';
  const order = key(a).localeCompare(key(b));
  return a.receipt.status === 'CLOSED' ? -order : order;
}

function filterMockNotices(query: ApiQuery): NoticeListItem[] {
  const statuses = toList(query.receiptStatus);
  const receiptStatuses = statuses.length > 0 ? statuses : ['UPCOMING', 'OPEN'];
  const regions = toList(query.region);
  const applicantTypes = toList(query.applicantType);
  const displayTypes = toList(query.displayType);
  const agencies = toList(query.agency);
  const keyword = toList(query.q)[0]?.trim() ?? '';

  return MOCK_NOTICES.filter(
    ({ item, regions: noticeRegions }) =>
      receiptStatuses.includes(item.receipt.status) &&
      isRegionMatched(noticeRegions, regions) &&
      isIncludedInSelection(agencies, item.agency) &&
      isIncludedInSelection(displayTypes, item.displayType) &&
      (applicantTypes.length === 0 ||
        item.applicantTypes.some((type) => applicantTypes.includes(type))) &&
      (keyword === '' ||
        item.title.includes(keyword) ||
        noticeRegions.some((region) =>
          `${region.province} ${region.district ?? ''}`.includes(keyword),
        )),
  )
    .map(({ item }) => item)
    .sort(compareNotices);
}

/** 거른 공고를 A11 모양의 한 쪽으로 싼다. 목록과 스크랩 목록이 같이 쓴다 */
function toMockNoticeListResponse(
  notices: readonly NoticeListItem[],
  query: ApiQuery,
): NoticeListResponse {
  const page = Number(query.page ?? 0);
  const size = Math.min(Number(query.size ?? MAX_PAGE_SIZE), MAX_PAGE_SIZE);
  return {
    asOf: MOCK_AS_OF,
    page,
    size,
    hasNext: (page + 1) * size < notices.length,
    totalCount: notices.length,
    regionUnknownCount: 0,
    resultFilter: { available: false, unavailableReason: 'NOT_EVALUATED' },
    items: notices
      .slice(page * size, (page + 1) * size)
      .map((item) => ({ ...item, bookmarked: isMockNoticeBookmarked(item.noticeId) })),
  };
}

/** A11 mock 응답. */
export function findMockNoticeList(query: ApiQuery): NoticeListResponse {
  return toMockNoticeListResponse(filterMockNotices(query), query);
}

/**
 * 스크랩한 공고만 mock 응답(-797). 탭·필터는 A11과 같은 조건으로 거르고, 최근 담은 순으로 둔다.
 * 저장 시각이 없어 스크랩 기억에 들어온 차례의 역순을 저장 시각 내림차순으로 본다.
 */
export function findMockBookmarkedNoticeList(query: ApiQuery): NoticeListResponse {
  const savedOrder = [...mockBookmarkedNoticeIds].reverse();
  const notices = filterMockNotices(query)
    .filter((item) => isMockNoticeBookmarked(item.noticeId))
    .sort((a, b) => savedOrder.indexOf(a.noticeId) - savedOrder.indexOf(b.noticeId));
  return {
    ...toMockNoticeListResponse(notices, query),
    // 조건을 걸지 않은 전체 스크랩 수. 빈 화면 문구를 가르는 데 쓴다
    bookmarkTotalCount: mockBookmarkedNoticeIds.size,
  };
}

// 스크랩한 공고(-778). 앱이 켜져 있는 동안 저장·해제(PUT·DELETE /me/notices/{noticeId}/bookmark)를 기억한다.
const mockBookmarkedNoticeIds = new Set<string>(['sh-gangseo-happy']);

export function isMockNoticeBookmarked(noticeId: string): boolean {
  return mockBookmarkedNoticeIds.has(noticeId);
}

/** 스크랩 저장·해제 mock. 응답 `data`는 없다 */
export function setMockNoticeBookmark(noticeId: string, bookmarked: boolean): null {
  if (bookmarked) {
    mockBookmarkedNoticeIds.add(noticeId);
  } else {
    mockBookmarkedNoticeIds.delete(noticeId);
  }
  return null;
}

/** A13 mock 응답. */
export function countMockNotices(query: ApiQuery): NoticeCountResponse {
  return { totalCount: filterMockNotices(query).length };
}

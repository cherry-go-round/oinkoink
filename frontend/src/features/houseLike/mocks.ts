// 공고별 찜 F1~F3(-593)·저장한 주택 F4~F6(-594) mock. 앱이 켜져 있는 동안 메모리에 저장한다.
// 주택은 공고 상세 주택 탭 mock(A15·A17, features/noticeDetail/mocks.ts)과 같은 모집단위·주택형을 쓴다.
// mock 주택은 공고마다 같아서 찜은 공고를 나누지 않고, 저장한 주택만 공고마다 하나씩 둔다.

import { ApiError } from '@/api/apiError';
import {
  findMockRecruitUnits,
  findMockRentConditions,
  findMockSummary,
  MOCK_SAVED_CLOSED_NOTICE_ID,
  MOCK_SAVED_UPCOMING_NOTICE_ID,
} from '@/features/noticeDetail/mocks';
import { getAsOfDate, shiftDate } from '@/utils/date';

import type {
  HouseLike,
  HouseLikeComplex,
  HouseLikeCountResponse,
  HouseLikeNearby,
  HouseLikesResponse,
  MoneyRange,
  SavedHouseResponse,
  SavedHousesResponse,
} from './types';

interface MockLikeState {
  recruitUnitId: string;
  houseType: string;
  likedAt: string;
}

interface MockSavedState {
  likeKey: string;
  savedAt: string;
}

// 「찜할 수 없는 주택형」(F2 404). 화면이 주택형을 받은 뒤 재추출 등으로 배정이 사라진 경우를 흉내 낸다.
const UNAVAILABLE_HOUSE_TYPES = new Set(['unit-guri-a1|59B']);

// 공고 상세 mock 공고(gh-dasan-happy)에 수원광교 21A를 찜·저장해 둔다. 공고 상세 06·신청 관리 신청 전 카드와
// 찜을 풀 때 확인 창을 바로 볼 수 있다.
const SEEDED_NOTICE_ID = 'gh-dasan-happy';

let mockLikes: MockLikeState[] = [
  { recruitUnitId: 'unit-suwon', houseType: '21A', likedAt: '2026-11-10T10:00:00+09:00' },
];
// 신청 관리 「신청 전」 탭에서 접수 전·접수 중·마감 세 카드를 함께 볼 수 있게 두 공고를 더 둔다(-795).
const mockSavedHouses = new Map<string, MockSavedState>([
  [
    MOCK_SAVED_UPCOMING_NOTICE_ID,
    { likeKey: 'unit-suwon|21A', savedAt: '2026-11-09T10:05:00+09:00' },
  ],
  [SEEDED_NOTICE_ID, { likeKey: 'unit-suwon|21A', savedAt: '2026-11-10T10:05:00+09:00' }],
  [
    MOCK_SAVED_CLOSED_NOTICE_ID,
    { likeKey: 'unit-suwon|21A', savedAt: '2026-11-11T10:05:00+09:00' },
  ],
]);

function createNearby(
  code: string,
  label: string,
  count: number,
  nearestName: string | null,
  nearestDistanceM: number | null,
): HouseLikeNearby {
  return {
    code,
    label,
    radiusM: code === 'BUS' ? 500 : 1000,
    count,
    nearestName,
    nearestDistanceM,
  };
}

// 단지 칸(-608). 어필 한 마디와 출퇴근(A29) 출발점을 볼 수 있게 좌표·주변 시설 거리를 서로 다르게 둔다.
const MOCK_COMPLEXES: Record<string, HouseLikeComplex> = {
  'unit-guri-a1': {
    name: '구리갈매(09,보금4) S1',
    address: '경기도 구리시 갈매중앙로 25',
    latitude: 37.6366,
    longitude: 127.1166,
    nearby: [
      createNearby('SW8', '지하철역', 1, '갈매역 경춘선', 876),
      createNearby('BUS', '버스 정류장', 4, '갈매동행정복지센터', 120),
      createNearby('CS2', '편의점', 9, 'CU 갈매중앙점', 90),
      createNearby('HP8', '병원', 6, '갈매연세의원', 410),
    ],
    // 화면 확인용 공개 샘플 사진(-739). 실제로는 단지가 하나인 LH 공고만 사진이 있다
    photo: {
      fileId: 'DOC-mock-complex-photo',
      label: '전경사진',
      url: 'https://picsum.photos/seed/oinkoink-guri/720/400',
      expiresAt: null,
    },
  },
  'unit-dasan': {
    name: '다산역 행복주택',
    address: '경기도 남양주시 다산중앙로 82',
    latitude: 37.6216,
    longitude: 127.1514,
    nearby: [
      createNearby('SW8', '지하철역', 1, '다산역 8호선', 580),
      createNearby('BUS', '버스 정류장', 6, '다산역', 210),
      createNearby('CS2', '편의점', 14, 'GS25 다산역점', 150),
      createNearby('HP8', '병원', 11, '다산서울내과', 300),
    ],
    photo: null,
  },
  'unit-suwon': {
    name: '수원광교 행복주택',
    address: '경기도 수원시 영통구 광교중앙로 140',
    latitude: 37.2885,
    longitude: 127.0512,
    nearby: [
      createNearby('SW8', '지하철역', 0, null, null),
      createNearby('BUS', '버스 정류장', 3, '광교중앙역', 300),
      createNearby('CS2', '편의점', 7, '세븐일레븐 광교점', 60),
      createNearby('HP8', '병원', 3, '광교연합의원', 900),
    ],
    photo: null,
  },
};

function getLikeKey(recruitUnitId: string, houseType: string): string {
  return `${recruitUnitId}|${houseType}`;
}

function getRange(values: number[]): MoneyRange | null {
  return values.length > 0 ? { min: Math.min(...values), max: Math.max(...values) } : null;
}

/** 명세 「금액 고르기」를 줄여 흉내 낸다: 해당 안 됨(FALSE)을 뺀 금액 행이 하나면 그 값, 여럿이면 범위. */
function createMockLike(
  noticeId: string,
  trackId: string | null,
  state: MockLikeState,
): HouseLike | null {
  const unit = findMockRecruitUnits(noticeId, null).units.find(
    (candidate) => candidate.recruitUnitId === state.recruitUnitId,
  );
  if (!unit) {
    return null;
  }
  // BE 「금액 고르기」처럼 그 주택형 행, 없으면 주택형 없는 행을 쓴다
  const appliedRows = findMockRentConditions(noticeId, state.recruitUnitId, trackId).rows.filter(
    (row) => row.condition?.appliesToMe !== 'FALSE',
  );
  const typeRows = appliedRows.filter((row) => row.houseType === state.houseType);
  const rows = typeRows.length > 0 ? typeRows : appliedRows.filter((row) => row.houseType === null);
  const pricedRows = rows.filter((row) => row.valueStatus === 'PRESENT');
  const isSingle = pricedRows.length === 1;
  return {
    recruitUnitId: unit.recruitUnitId,
    houseType: state.houseType,
    name: unit.name,
    regionLabel: unit.regionLabel,
    exclusiveAreaM2: rows.find((row) => row.exclusiveAreaM2 !== null)?.exclusiveAreaM2 ?? null,
    rent: isSingle
      ? { deposit: pricedRows[0].deposit, monthlyRent: pricedRows[0].monthlyRent }
      : null,
    rentRange:
      pricedRows.length > 1
        ? {
            deposit: getRange(
              pricedRows.flatMap((row) => (row.deposit === null ? [] : [row.deposit])),
            ),
            monthlyRent: getRange(
              pricedRows.flatMap((row) => (row.monthlyRent === null ? [] : [row.monthlyRent])),
            ),
          }
        : null,
    rentConditional: pricedRows.length > 1,
    saved:
      mockSavedHouses.get(noticeId)?.likeKey === getLikeKey(state.recruitUnitId, state.houseType),
    likedAt: state.likedAt,
    complex: MOCK_COMPLEXES[unit.recruitUnitId] ?? null,
  };
}

/** F1 찜 목록 */
export function listMockHouseLikes(noticeId: string, trackId: string | null): HouseLikesResponse {
  const likes = mockLikes
    .map((state) => createMockLike(noticeId, trackId, state))
    .filter((like): like is HouseLike => like !== null);
  return { noticeId, trackId, likeCount: likes.length, likes };
}

/** F2 찜하기. 이미 찜했으면 그대로 둔다. */
export function likeMockHouse(
  noticeId: string,
  recruitUnitId: string,
  houseType: string,
  trackId: string | null,
): HouseLikeCountResponse {
  // BE처럼 공급 배정 주택형(A15 `houseTypes`)으로 확인한다(-560). A17 행의 주택형과 다를 수 있다
  const hasHouseType = findMockRecruitUnits(noticeId, trackId)
    .units.find((unit) => unit.recruitUnitId === recruitUnitId)
    ?.houseTypes.includes(houseType);
  if (!hasHouseType || UNAVAILABLE_HOUSE_TYPES.has(getLikeKey(recruitUnitId, houseType))) {
    throw new ApiError(404, 'HOUSE_NOT_FOUND', '찜할 수 없는 주택이에요.');
  }
  const isLiked = mockLikes.some(
    (state) => state.recruitUnitId === recruitUnitId && state.houseType === houseType,
  );
  if (!isLiked) {
    mockLikes = [...mockLikes, { recruitUnitId, houseType, likedAt: new Date().toISOString() }];
  }
  return { noticeId, trackId, likeCount: listMockHouseLikes(noticeId, trackId).likeCount };
}

/** F3 찜 풀기. 찜하지 않은 주택이어도 성공한다. 저장한 주택이면 저장도 함께 풀린다. */
export function unlikeMockHouse(
  noticeId: string,
  recruitUnitId: string,
  houseType: string,
  trackId: string | null,
): HouseLikeCountResponse {
  const likeKey = getLikeKey(recruitUnitId, houseType);
  mockLikes = mockLikes.filter(
    (state) => getLikeKey(state.recruitUnitId, state.houseType) !== likeKey,
  );
  for (const [savedNoticeId, saved] of mockSavedHouses) {
    if (saved.likeKey === likeKey) {
      mockSavedHouses.delete(savedNoticeId);
    }
  }
  return { noticeId, trackId, likeCount: listMockHouseLikes(noticeId, trackId).likeCount };
}

/** F4 저장하기·다시 고르기. 찜한 주택만 저장할 수 있다. 같은 주택이면 저장 시각을 그대로 둔다. */
export function saveMockHouse(
  noticeId: string,
  recruitUnitId: string,
  houseType: string,
): SavedHouseResponse {
  const likeKey = getLikeKey(recruitUnitId, houseType);
  const isLiked = mockLikes.some(
    (state) => getLikeKey(state.recruitUnitId, state.houseType) === likeKey,
  );
  if (!isLiked) {
    throw new ApiError(409, 'HOUSE_NOT_LIKED', '찜한 주택만 저장할 수 있어요.');
  }
  if (mockSavedHouses.get(noticeId)?.likeKey !== likeKey) {
    // 다시 고르면 새 시각이 찍혀 F6 맨 뒤로 간다.
    mockSavedHouses.delete(noticeId);
    mockSavedHouses.set(noticeId, { likeKey, savedAt: new Date().toISOString() });
  }
  return { noticeId, recruitUnitId, houseType };
}

/** F5 저장 취소. 찜은 남는다. */
export function clearMockSavedHouse(noticeId: string): null {
  mockSavedHouses.delete(noticeId);
  return null;
}

/** F6 저장한 주택 목록. 접수 마감은 오늘에서 12일 뒤로 둔다(04-3 「접수 마감 D-12」). */
export function listMockSavedHouses(): SavedHousesResponse {
  const asOf = new Date().toISOString();
  const today = getAsOfDate(asOf);
  return {
    asOf,
    items: [...mockSavedHouses].map(([noticeId, saved]) => {
      const [recruitUnitId, houseType] = saved.likeKey.split('|');
      const summary = findMockSummary(noticeId);
      return {
        noticeId,
        agency: summary.agency,
        noticeTitle: summary.title,
        corrected: summary.corrected,
        recruitUnitId,
        houseType,
        savedAt: saved.savedAt,
        nextSchedule:
          summary.receipt.status === 'CLOSED'
            ? null
            : {
                event: 'APPLY',
                point: 'END',
                sourceLabel: '청약 접수',
                dateStatus: 'FIXED',
                date: shiftDate(today, 12),
                time: '17:00',
              },
      };
    }),
  };
}

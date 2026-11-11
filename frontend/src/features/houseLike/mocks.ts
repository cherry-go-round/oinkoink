// 공고별 찜 F1~F3 mock(-593). 앱이 켜져 있는 동안 메모리에 저장한다.
// 주택은 공고 상세 주택 탭 mock(A15·A17, features/announcementDetail/mocks.ts)과 같은 모집단위·주택형을 쓴다.
// mock 주택은 공고마다 같아서 찜도 공고를 나누지 않는다.

import { ApiError } from '@/api/apiError';
import { findMockRecruitUnits, findMockRentConditions } from '@/features/announcementDetail/mocks';

import type { HouseLike, HouseLikeCountResponse, HouseLikesResponse, MoneyRange } from './types';

interface MockLikeState {
  recruitUnitId: string;
  houseType: string;
  saved: boolean;
  likedAt: string;
}

// 「찜할 수 없는 주택형」(F2 404). A17 행은 있지만 공급 배정이 없는 경우를 흉내 낸다.
const UNAVAILABLE_HOUSE_TYPES = new Set(['unit-guri-a1|59B']);

// 수원광교 21A는 저장한 주택(-594 저장됨)으로 미리 찜해 둔다. 찜을 풀 때 확인 창을 볼 수 있다.
let mockLikes: MockLikeState[] = [
  {
    recruitUnitId: 'unit-suwon',
    houseType: '21A',
    saved: true,
    likedAt: '2026-11-10T10:00:00+09:00',
  },
];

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
  const rows = findMockRentConditions(noticeId, state.recruitUnitId, trackId).rows.filter(
    (row) => row.houseType === state.houseType && row.condition?.appliesToMe !== 'FALSE',
  );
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
    saved: state.saved,
    likedAt: state.likedAt,
    complex: null,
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
  const hasHouseType = findMockRentConditions(noticeId, recruitUnitId, trackId).rows.some(
    (row) => row.houseType === houseType,
  );
  if (!hasHouseType || UNAVAILABLE_HOUSE_TYPES.has(getLikeKey(recruitUnitId, houseType))) {
    throw new ApiError(404, 'HOUSE_NOT_FOUND', '찜할 수 없는 주택이에요.');
  }
  const isLiked = mockLikes.some(
    (state) => state.recruitUnitId === recruitUnitId && state.houseType === houseType,
  );
  if (!isLiked) {
    mockLikes = [
      ...mockLikes,
      { recruitUnitId, houseType, saved: false, likedAt: new Date().toISOString() },
    ];
  }
  return { noticeId, trackId, likeCount: listMockHouseLikes(noticeId, trackId).likeCount };
}

/** F3 찜 풀기. 찜하지 않은 주택이어도 성공한다. 저장도 함께 풀린다. */
export function unlikeMockHouse(
  noticeId: string,
  recruitUnitId: string,
  houseType: string,
  trackId: string | null,
): HouseLikeCountResponse {
  mockLikes = mockLikes.filter(
    (state) => !(state.recruitUnitId === recruitUnitId && state.houseType === houseType),
  );
  return { noticeId, trackId, likeCount: listMockHouseLikes(noticeId, trackId).likeCount };
}

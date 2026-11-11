// 공고별 찜 API(F1~F3, -534). mock 모드에서는 api/mocks가 mocks.ts로 답한다.
// 실서버 연동 확인·오류 처리 보강은 -560에서 한다.

import { requestApi } from '@/api/client';

import type { HouseLikeCountResponse, HouseLikesResponse } from './types';

function getLikesPath(noticeId: string): string {
  return `/me/notices/${encodeURIComponent(noticeId)}/house-likes`;
}

function getLikePath(noticeId: string, recruitUnitId: string, houseType: string): string {
  return `${getLikesPath(noticeId)}/${encodeURIComponent(recruitUnitId)}/${encodeURIComponent(houseType)}`;
}

/** F1 공고별 찜 목록·찜 개수. 공고 상세에서 고른 신청 구분을 같이 보낸다. */
export function listHouseLikes(
  noticeId: string,
  trackId: string | null,
): Promise<HouseLikesResponse> {
  return requestApi<HouseLikesResponse>('GET', getLikesPath(noticeId), {
    query: { trackId: trackId ?? undefined },
  });
}

/** F2 찜하기. 이미 찜했으면 그대로 둔다. 찜할 수 없는 주택형이면 404 `HOUSE_NOT_FOUND` */
export function likeHouse(
  noticeId: string,
  recruitUnitId: string,
  houseType: string,
  trackId: string | null,
): Promise<HouseLikeCountResponse> {
  return requestApi<HouseLikeCountResponse>(
    'PUT',
    getLikePath(noticeId, recruitUnitId, houseType),
    { query: { trackId: trackId ?? undefined } },
  );
}

/** F3 찜 풀기. 찜하지 않은 주택이어도 성공한다. 저장한 주택이면 저장도 풀린다 */
export function unlikeHouse(
  noticeId: string,
  recruitUnitId: string,
  houseType: string,
  trackId: string | null,
): Promise<HouseLikeCountResponse> {
  return requestApi<HouseLikeCountResponse>(
    'DELETE',
    getLikePath(noticeId, recruitUnitId, houseType),
    { query: { trackId: trackId ?? undefined } },
  );
}

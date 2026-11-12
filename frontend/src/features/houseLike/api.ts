// 공고별 찜(F1~F3, -534)과 저장한 주택(F4~F6, -535). F1~F3는 -560에서 실서버로 확인했다. F4~F6 실서버 확인은 -561이다.
// mock 모드에서는 api/mocks가 mocks.ts로 답한다.

import { requestApi, requestApiWithoutData } from '@/api/client';

import type {
  HouseLikeCountResponse,
  HouseLikesResponse,
  SavedHouseResponse,
  SavedHousesResponse,
} from './types';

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

/**
 * F4 저장하기. 「다시 고르기」도 같다(이전 저장이 풀리고 이 주택으로 옮긴다).
 * 찜한 주택만 저장할 수 있다(409 `HOUSE_NOT_LIKED`). 신청 구분과 무관해 `trackId`가 없다.
 */
export function saveHouse(
  noticeId: string,
  recruitUnitId: string,
  houseType: string,
): Promise<SavedHouseResponse> {
  return requestApi<SavedHouseResponse>(
    'PUT',
    `/me/notices/${encodeURIComponent(noticeId)}/saved-house/${encodeURIComponent(recruitUnitId)}/${encodeURIComponent(houseType)}`,
  );
}

/** F5 저장 취소. 찜은 남는다. 06 「이 공고에 저장한 주택」 상자의 「저장 취소」가 부른다(-561). */
export function clearSavedHouse(noticeId: string): Promise<void> {
  return requestApiWithoutData('DELETE', `/me/notices/${encodeURIComponent(noticeId)}/saved-house`);
}

/** F6 저장한 주택 목록. 신청 기록이 아직 없는 공고만 온다. */
export function listSavedHouses(): Promise<SavedHousesResponse> {
  return requestApi<SavedHousesResponse>('GET', '/me/saved-houses');
}

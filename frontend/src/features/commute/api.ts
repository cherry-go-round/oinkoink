// 내 장소(U6~U10)와 출퇴근 경로(A29) 호출(-627). mock 모드면 features/commute/mocks.ts의 응답이 온다.

import { requestApi, requestApiWithoutData } from '@/api/client';

import type {
  CommuteItem,
  CommuteOrigin,
  CommuteResponse,
  MemberPlace,
  MemberPlacesResponse,
  PlaceCandidate,
  PlaceSaveRequest,
  PlaceSearchResponse,
} from './types';

/** U6 내 장소 목록(저장한 순서) */
export async function listMyPlaces(): Promise<MemberPlace[]> {
  const response = await requestApi<MemberPlacesResponse>('GET', '/me/places');
  return response.places;
}

/** U7 내 장소 추가 */
export function createMyPlace(request: PlaceSaveRequest): Promise<MemberPlace> {
  return requestApi<MemberPlace>('POST', '/me/places', { body: request });
}

/** U8 내 장소 수정. 보낸 내용으로 통째 바꾼다(-637) */
export function updateMyPlace(placeId: string, request: PlaceSaveRequest): Promise<MemberPlace> {
  return requestApi<MemberPlace>('PUT', `/me/places/${encodeURIComponent(placeId)}`, {
    body: request,
  });
}

/** U9 내 장소 삭제 */
export function deleteMyPlace(placeId: string): Promise<void> {
  return requestApiWithoutData('DELETE', `/me/places/${encodeURIComponent(placeId)}`);
}

/** U10 장소 이름으로 찾기 */
export async function searchPlaces(query: string): Promise<PlaceCandidate[]> {
  const response = await requestApi<PlaceSearchResponse>('GET', '/me/places/search', {
    query: { query },
  });
  return response.places;
}

/** A29 단지 하나에서 내 장소까지의 경로. 출발점이 하나라 칸도 하나다. */
export async function getCommute(placeId: string, origin: CommuteOrigin): Promise<CommuteItem> {
  const response = await requestApi<CommuteResponse>('POST', '/me/commutes', {
    body: { placeId, origins: [origin] },
  });
  const item = response.items[0];
  if (!item) {
    throw new Error('출퇴근 경로 응답에 칸이 없습니다.');
  }
  return item;
}

/**
 * A29 여러 단지에서 내 장소까지의 경로를 한 번에 받는다(출발점 최대 10곳). 이상형 월드컵 시작 때 참가 카드
 * 좌표로 한 번 부른다(-594). 응답 칸은 출발점 `key`로 찾는다.
 */
export async function listCommutes(
  placeId: string,
  origins: CommuteOrigin[],
): Promise<CommuteResponse> {
  return requestApi<CommuteResponse>('POST', '/me/commutes', {
    body: { placeId, origins },
  });
}

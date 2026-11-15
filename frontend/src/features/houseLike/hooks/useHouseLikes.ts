import { useQuery, useQueryClient } from '@tanstack/react-query';

import { getRequestState } from '@/api/queryState';
import { listRentConditions } from '@/features/noticeDetail/api';

import { likeHouse, listHouseLikes, unlikeHouse } from '../api';
import { listHouseTypeOptions, type HouseTypeOption } from '../likeEntry';
import { houseLikeKeys } from '../queryKeys';
import type { HouseLikeCountResponse, HouseLikesResponse } from '../types';

/**
 * 공고별 찜(F1)과 찜하기·풀기(F2·F3). 공고 상세에서 고른 신청 구분(`trackId`)을 세 API에 같이 보낸다.
 * 같은 공고의 하트·입구 줄이 같은 키를 써서 한 번 받은 값을 같이 본다.
 */
export function useHouseLikes(noticeId: string, trackId: string | null) {
  const queryClient = useQueryClient();
  const listKey = houseLikeKeys.list(noticeId, trackId);
  const query = useQuery({
    queryKey: listKey,
    queryFn: () => listHouseLikes(noticeId, trackId),
  });

  // F2·F3 응답의 개수로 입구 문구를 바로 바꾸고, 하트 채움은 F1을 다시 받아 맞춘다(명세 FE 연동 메모).
  async function applyLikeCount(response: HouseLikeCountResponse): Promise<number> {
    queryClient.setQueryData<HouseLikesResponse>(listKey, (current) =>
      current ? { ...current, likeCount: response.likeCount } : current,
    );
    await queryClient.invalidateQueries({ queryKey: listKey });
    return response.likeCount;
  }

  /**
   * 하트를 누른 단지의 주택형. 주택형은 A15 `houseTypes`이고, A17은 면적·금액 표시용이라 같은 단지를 다시 누르면
   * 받아 둔 값을 쓴다. A17이 실패하면 면적·금액 없이 주택형만 보인다(찜에는 주택형만 있으면 된다).
   */
  async function listHouseTypes(
    recruitUnitId: string,
    houseTypes: readonly string[],
    houseTypeKeys: Readonly<Record<string, string>> = {},
  ): Promise<HouseTypeOption[]> {
    if (houseTypes.length === 0) {
      return [];
    }
    const rows = await queryClient
      .fetchQuery({
        queryKey: houseLikeKeys.houseTypes(noticeId, recruitUnitId, trackId),
        queryFn: () => listRentConditions(noticeId, recruitUnitId, trackId),
      })
      .then((response) => response.rows)
      .catch(() => []);
    return listHouseTypeOptions(houseTypes, rows, houseTypeKeys);
  }

  /** F2 찜하기. 찜한 뒤 이 공고의 찜 개수를 돌려준다. */
  async function addHouseLike(recruitUnitId: string, houseType: string): Promise<number> {
    return applyLikeCount(await likeHouse(noticeId, recruitUnitId, houseType, trackId));
  }

  /** F3 찜 풀기. 푼 뒤 이 공고의 찜 개수를 돌려준다. */
  async function removeHouseLike(recruitUnitId: string, houseType: string): Promise<number> {
    return applyLikeCount(await unlikeHouse(noticeId, recruitUnitId, houseType, trackId));
  }

  const { data, error, reload } = getRequestState(query);
  return {
    /** F1 응답. 받기 전이거나 실패했으면 null */
    data,
    error,
    reload,
    listHouseTypes,
    addHouseLike,
    removeHouseLike,
  };
}

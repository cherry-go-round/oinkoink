import { useQueryClient } from '@tanstack/react-query';

import { clearSavedHouse, likeHouse, listHouseLikes, listSavedHouses, saveHouse } from '../api';
import { findHouseLike } from '../likeEntry';
import { houseLikeKeys } from '../queryKeys';
import type { HouseLike, SavedHouseItem } from '../types';

export interface SavedHouseResult {
  /** F6에서 찾은 이 공고 항목. 신청 기록이 이미 있는 공고면 F6에 없어 null */
  item: SavedHouseItem | null;
  asOf: string;
}

/**
 * 04-2 「저장하기」(F4). 「다시 고르기」도 같은 호출이다(이전 저장이 이 주택으로 옮겨진다).
 * 저장 뒤 찜(F1)·저장한 주택(F6)을 다시 받고, 04-3 접수 마감 D-day에 쓸 이 공고의 F6 항목을 돌려준다.
 */
export function useSaveHouse(noticeId: string) {
  const queryClient = useQueryClient();

  async function saveChampion(
    house: Pick<HouseLike, 'recruitUnitId' | 'houseType'>,
  ): Promise<SavedHouseResult> {
    await saveHouse(noticeId, house.recruitUnitId, house.houseType);
    await queryClient.invalidateQueries({ queryKey: houseLikeKeys.all });
    const savedHouses = await queryClient.fetchQuery({
      queryKey: houseLikeKeys.savedList(),
      queryFn: listSavedHouses,
    });
    return {
      item: savedHouses.items.find((item) => item.noticeId === noticeId) ?? null,
      asOf: savedHouses.asOf,
    };
  }

  /**
   * 주택 탭 「신청할 주택 고르기」(-841). F4는 찜한 주택만 받아서(409 `HOUSE_NOT_LIKED`) 찜하지 않은 주택형이면
   * 찜(F2)을 먼저 한다. 저장이 실패해도 찜은 남긴다(하트를 맞추려고 찜 목록만 다시 받는다).
   * 정하기 완료 시트가 주택 이름·금액을 쓰도록 다시 받은 찜(F1)에서 정한 주택을 찾아 돌려준다.
   */
  async function pickHouse(
    recruitUnitId: string,
    houseType: string,
    trackId: string | null,
    isLiked: boolean,
  ): Promise<{ house: HouseLike | null; result: SavedHouseResult }> {
    if (!isLiked) {
      await likeHouse(noticeId, recruitUnitId, houseType, trackId);
    }
    let result: SavedHouseResult;
    try {
      result = await saveChampion({ recruitUnitId, houseType });
    } catch (error) {
      if (!isLiked) {
        await queryClient.invalidateQueries({ queryKey: houseLikeKeys.all });
      }
      throw error;
    }
    const likes = await queryClient.fetchQuery({
      queryKey: houseLikeKeys.list(noticeId, trackId),
      queryFn: () => listHouseLikes(noticeId, trackId),
    });
    return { house: findHouseLike(likes.likes, recruitUnitId, houseType) ?? null, result };
  }

  /** 06 「저장 취소」(F5, -561). 찜은 남는다. 찜(F1)·저장한 주택(F6)을 다시 받는다 */
  async function clearSaved(): Promise<void> {
    await clearSavedHouse(noticeId);
    await queryClient.invalidateQueries({ queryKey: houseLikeKeys.all });
  }

  return { saveChampion, pickHouse, clearSaved };
}

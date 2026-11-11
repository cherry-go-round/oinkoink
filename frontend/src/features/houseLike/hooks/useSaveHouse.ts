import { useQueryClient } from '@tanstack/react-query';

import { clearSavedHouse, listSavedHouses, saveHouse } from '../api';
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

  async function saveChampion(house: HouseLike): Promise<SavedHouseResult> {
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

  /** 06 「저장 취소」(F5, -561). 찜은 남는다. 찜(F1)·저장한 주택(F6)을 다시 받는다 */
  async function clearSaved(): Promise<void> {
    await clearSavedHouse(noticeId);
    await queryClient.invalidateQueries({ queryKey: houseLikeKeys.all });
  }

  return { saveChampion, clearSaved };
}

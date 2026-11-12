import { useQuery } from '@tanstack/react-query';

import { listCommutes, listMyPlaces } from '@/features/commute/api';

import { houseLikeKeys } from '../queryKeys';
import type { HouseLike } from '../types';

/** A29가 한 번에 받는 출발점 수 */
const COMMUTE_ORIGIN_LIMIT = 10;

export interface WorldCupCommutes {
  /** 「직장」 같은 내 장소 이름 */
  placeLabel: string;
  /** 출발점 key(`recruitUnitId|houseType`) → 대중교통 분. 경로가 없으면 빠진다 */
  minutesByKey: Record<string, number>;
}

export function getCommuteKey(house: HouseLike): string {
  return `${house.recruitUnitId}|${house.houseType}`;
}

/**
 * 대결 카드의 출퇴근 시간(-538 11/10). 월드컵 시작 때 내 장소(U6) 첫 번째로 참가 카드 단지 좌표를 한 번에 부른다.
 * A29는 하루 호출 상한이 있어 같은 참가 단지면 다시 부르지 않는다. 장소·좌표가 없거나 실패하면 null(줄을 숨김).
 */
export function useWorldCupCommutes(houses: readonly HouseLike[], isEnabled: boolean) {
  const origins = houses
    .filter((house) => house.complex?.latitude != null && house.complex.longitude != null)
    .slice(0, COMMUTE_ORIGIN_LIMIT)
    .map((house) => ({
      key: getCommuteKey(house),
      latitude: house.complex?.latitude ?? 0,
      longitude: house.complex?.longitude ?? 0,
    }));
  const query = useQuery({
    queryKey: houseLikeKeys.commutes(origins.map((origin) => origin.key)),
    queryFn: async (): Promise<WorldCupCommutes | null> => {
      const [place] = await listMyPlaces();
      if (!place) {
        return null;
      }
      const response = await listCommutes(place.placeId, origins);
      const minutesByKey: Record<string, number> = {};
      for (const item of response.items) {
        if (item.status === 'OK' && item.totalMinutes !== null) {
          minutesByKey[item.key] = item.totalMinutes;
        }
      }
      return { placeLabel: place.label, minutesByKey };
    },
    enabled: isEnabled && origins.length > 0,
    staleTime: Infinity,
    retry: false,
  });
  return query.data ?? null;
}

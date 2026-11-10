import { useQuery } from '@tanstack/react-query';

import { getRequestState } from '@/api/queryState';

import { getCommute } from '../api';
import { commuteKeys } from '../queryKeys';
import type { CommuteOrigin } from '../types';

/** BE가 같은 경로를 10분 다시 쓰므로 앱도 그동안 다시 부르지 않는다. */
const ROUTE_STALE_TIME = 10 * 60 * 1000;

/**
 * 단지 하나에서 고른 장소까지의 경로(A29). 장소를 고르기 전(placeId null)에는 부르지 않는다.
 * POST지만 같은 입력이면 같은 결과라 조회처럼 캐시한다.
 */
export function useCommuteRoute(placeId: string | null, origin: CommuteOrigin) {
  const query = useQuery({
    queryKey: commuteKeys.route(placeId ?? '', origin.latitude, origin.longitude),
    queryFn: () => getCommute(placeId ?? '', origin),
    enabled: placeId != null,
    staleTime: ROUTE_STALE_TIME,
  });
  return { ...getRequestState(query), isLoading: placeId != null && query.isPending };
}

import { useQuery } from '@tanstack/react-query';

import { getRequestState } from '@/api/queryState';

import { searchPlaces } from '../api';
import { commuteKeys } from '../queryKeys';

/**
 * 장소 이름으로 찾기(U10). 시트가 넘긴 검색어(치다 0.3초 멈춤·검색 키)로 부른다. 빈 검색어면 부르지 않는다.
 * 같은 검색어는 캐시를 쓴다.
 */
export function usePlaceSearch(submittedQuery: string) {
  const query = submittedQuery.trim();
  const result = useQuery({
    queryKey: commuteKeys.search(query),
    queryFn: () => searchPlaces(query),
    enabled: query.length > 0,
    retry: false,
  });
  return { ...getRequestState(result), isLoading: query.length > 0 && result.isPending };
}

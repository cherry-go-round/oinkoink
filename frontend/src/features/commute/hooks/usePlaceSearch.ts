import { useQuery } from '@tanstack/react-query';

import { getRequestState } from '@/api/queryState';

import { searchPlaces } from '../api';
import { commuteKeys } from '../queryKeys';

/**
 * 장소 이름으로 찾기(U10). 검색어를 확정(검색 버튼·엔터)했을 때만 부른다. 빈 검색어면 부르지 않는다.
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

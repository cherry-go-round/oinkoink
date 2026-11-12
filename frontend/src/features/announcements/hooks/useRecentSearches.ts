import { useCallback, useEffect, useState } from 'react';

import { getStoredValue, setStoredValue } from '@/storage/deviceStorage';

import { addRecentSearch, parseRecentSearches, removeRecentSearch } from '../recentSearches';

const RECENT_SEARCHES_KEY = 'announcements.recent-searches.v1';

export interface RecentSearchesState {
  /** 최근 검색어(최신순). 읽기 전이나 읽지 못했으면 빈 목록 */
  searches: string[];
  addSearch: (keyword: string) => void;
  removeSearch: (keyword: string) => void;
  clearSearches: () => void;
}

/**
 * 공고 검색의 최근 검색어. 화면을 열 때 기기 저장값을 한 번 읽는다.
 * 편의 기능이라 읽기·저장이 실패해도 알리지 않고 화면의 목록만 쓴다.
 */
export function useRecentSearches(): RecentSearchesState {
  const [searches, setSearches] = useState<string[]>([]);

  useEffect(() => {
    let active = true;
    getStoredValue(RECENT_SEARCHES_KEY)
      .then((stored) => {
        if (active) {
          // 읽는 동안 더한 검색어가 있으면 그것을 앞에 둔다.
          setSearches((current) =>
            current.reduceRight(addRecentSearch, parseRecentSearches(stored)),
          );
        }
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, []);

  const update = useCallback((change: (current: string[]) => string[]) => {
    setSearches((current) => {
      const next = change(current);
      setStoredValue(RECENT_SEARCHES_KEY, JSON.stringify(next)).catch(() => undefined);
      return next;
    });
  }, []);

  const addSearch = useCallback(
    (keyword: string) => update((current) => addRecentSearch(current, keyword)),
    [update],
  );
  const removeSearch = useCallback(
    (keyword: string) => update((current) => removeRecentSearch(current, keyword)),
    [update],
  );
  const clearSearches = useCallback(() => update(() => []), [update]);

  return { searches, addSearch, removeSearch, clearSearches };
}

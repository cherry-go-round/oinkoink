import { useInfiniteQuery, useQueries } from '@tanstack/react-query';
import { useCallback } from 'react';

import { countSearchedNotices, searchNotices } from '../api';
import { getNextNoticePage, joinNoticePages } from '../noticePages';
import { noticeKeys } from '../queryKeys';
import type { AnnouncementStatusTab, NoticeListItem, NoticeListResponse } from '../types';

export interface NoticeSearchState {
  items: NoticeListItem[];
  /** 마지막으로 받은 쪽의 응답. 첫 쪽을 받기 전에는 null */
  response: NoticeListResponse | null;
  /** 첫 쪽이나 다음 쪽을 부르는 중 */
  isLoading: boolean;
  error: Error | null;
  /** 다음 쪽이 있으면 불러온다. 불러오는 중이거나 실패 상태면 무시한다 */
  loadMore: () => void;
  /** 실패한 쪽을 다시 부른다 */
  reload: () => void;
}

/**
 * 탭 하나의 검색 결과(A11 `q`)를 20건씩 이어 붙인다. 검색어(keyword)가 null이면(아직 제출 전) 부르지 않는다.
 * 쪽 넘김·실패 처리는 공고 목록(useNoticeList)과 같다.
 */
export function useNoticeSearch(
  statusTab: AnnouncementStatusTab,
  keyword: string | null,
): NoticeSearchState {
  const query = useInfiniteQuery({
    queryKey: noticeKeys.search(statusTab, keyword ?? ''),
    queryFn: ({ pageParam }) => searchNotices(statusTab, keyword ?? '', pageParam),
    initialPageParam: 0,
    getNextPageParam: getNextNoticePage,
    enabled: keyword !== null,
  });

  const pages = query.data?.pages ?? [];
  const isLoading = keyword !== null && (query.isPending || query.isFetchingNextPage);
  const error = query.isFetching ? null : query.error;
  const { hasNextPage, fetchNextPage, refetch, isFetchNextPageError } = query;

  const loadMore = useCallback(() => {
    if (!isLoading && error === null && hasNextPage) {
      fetchNextPage();
    }
  }, [isLoading, error, hasNextPage, fetchNextPage]);

  const reload = useCallback(() => {
    if (isFetchNextPageError) {
      fetchNextPage();
    } else {
      refetch();
    }
  }, [isFetchNextPageError, fetchNextPage, refetch]);

  return {
    items: joinNoticePages(pages),
    response: pages[pages.length - 1] ?? null,
    isLoading,
    error,
    loadMore,
    reload,
  };
}

const SEARCH_TABS: AnnouncementStatusTab[] = ['beforeReceipt', 'receiving', 'closed'];

export interface NoticeSearchCounts {
  /** 탭별 건수. 받기 전이거나 실패한 탭은 null */
  counts: Record<AnnouncementStatusTab, number | null>;
  /** 세 탭을 모두 받았는지 */
  isDone: boolean;
  /** 하나라도 실패했으면 그 오류 */
  error: Error | null;
  reload: () => void;
}

/** 검색 화면 상태 탭의 건수(A13 세 번). 검색어가 null이면 부르지 않는다. */
export function useNoticeSearchCounts(keyword: string | null): NoticeSearchCounts {
  const queries = useQueries({
    queries: SEARCH_TABS.map((tab) => ({
      queryKey: noticeKeys.searchCount(tab, keyword ?? ''),
      queryFn: () => countSearchedNotices(tab, keyword ?? ''),
      enabled: keyword !== null,
    })),
  });
  const counts = Object.fromEntries(
    SEARCH_TABS.map((tab, index) => [tab, queries[index].data ?? null]),
  ) as Record<AnnouncementStatusTab, number | null>;
  const failed = queries.find((query) => query.isError && !query.isFetching);
  return {
    counts,
    isDone: keyword !== null && queries.every((query) => query.isSuccess),
    error: failed?.error ?? null,
    reload: () => {
      for (const query of queries) {
        if (query.isError) {
          query.refetch();
        }
      }
    },
  };
}

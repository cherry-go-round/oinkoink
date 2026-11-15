import { useInfiniteQuery, useQueryClient, type InfiniteData } from '@tanstack/react-query';
import { useCallback } from 'react';

import { listBookmarkedNotices, listNotices } from '../api';
import { getNextNoticePage, joinNoticePages } from '../noticePages';
import { noticeKeys } from '../queryKeys';
import type { NoticeFilters, NoticeStatusTab, NoticeListItem, NoticeListResponse } from '../types';

/** 어느 목록을 보는지. 「스크랩만 보기」를 켜면 `bookmarked`다 */
export type NoticeListSource = 'all' | 'bookmarked';

export interface NoticeListState {
  items: NoticeListItem[];
  /** 마지막으로 받은 쪽의 응답. 첫 쪽을 받기 전에는 null */
  response: NoticeListResponse | null;
  /** 첫 쪽이나 다음 쪽을 부르는 중. 받은 쪽을 뒤에서 다시 받는 중(앱 복귀 등)에는 false */
  isLoading: boolean;
  error: Error | null;
  /** 다음 쪽이 있으면 불러온다. 불러오는 중이거나 실패 상태면 무시한다 */
  loadMore: () => void;
  /** 실패한 쪽을 다시 부른다 */
  reload: () => void;
  /** 받은 쪽을 첫 쪽만 남기고 새로 받는다. 하단 「공고」 탭을 다시 눌렀을 때 쓴다 */
  refresh: () => void;
}

/**
 * 공고 목록을 20건씩 이어 붙인다(react-query 쪽 넘김). 탭·필터·관심 지역이 바뀌면 키가 바뀌어
 * 첫 쪽부터 부르고, 늦게 도착한 이전 조건의 응답은 react-query가 버린다. filters가 null이면
 * (관심 지역을 아직 모름) 부르지 않는다. 다른 탭에서 돌아와도 다시 부르지 않고, 앱이 배경에서
 * 돌아오면(useAppStateFocus) 받은 쪽을 다시 받는다.
 * `source`가 `bookmarked`면 스크랩한 공고만 부른다(-797). 응답 모양이 같아 키와 호출만 갈린다.
 */
export function useNoticeList(
  statusTab: NoticeStatusTab,
  filters: NoticeFilters | null,
  source: NoticeListSource = 'all',
): NoticeListState {
  const queryClient = useQueryClient();
  const isBookmarked = source === 'bookmarked';
  // 꺼 둔 동안에도 키는 있어야 해서 빈 조건을 넣는다(부르지는 않는다).
  const queryKey = (isBookmarked ? noticeKeys.bookmarkList : noticeKeys.list)(
    statusTab,
    filters ?? EMPTY_FILTERS,
  );
  const query = useInfiniteQuery({
    queryKey,
    queryFn: ({ pageParam }) =>
      (isBookmarked ? listBookmarkedNotices : listNotices)(
        statusTab,
        filters ?? EMPTY_FILTERS,
        pageParam,
      ),
    initialPageParam: 0,
    getNextPageParam: getNextNoticePage,
    enabled: filters !== null,
  });

  const pages = query.data?.pages ?? [];
  const isLoading = query.isPending || query.isFetchingNextPage;
  // 다시 부르는 중에는 오류 대신 불러오는 중으로 보인다. 다음 쪽이 실패해도 받은 카드는 남는다.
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

  // 키·조건 객체는 렌더마다 새로 만들어지므로, 내용(keyText)과 켜짐 여부로만 바뀌게 한다.
  const keyText = JSON.stringify(queryKey);
  const isEnabled = filters !== null;
  const refresh = useCallback(() => {
    if (!isEnabled) {
      return;
    }
    // 쪽 목록을 다시 부르면 받은 쪽을 전부 다시 받으므로, 첫 쪽만 남긴 뒤 다시 부른다.
    queryClient.setQueryData<InfiniteData<NoticeListResponse, number>>(
      JSON.parse(keyText),
      (data) => data && { pages: data.pages.slice(0, 1), pageParams: data.pageParams.slice(0, 1) },
    );
    refetch();
  }, [queryClient, keyText, isEnabled, refetch]);

  return {
    items: joinNoticePages(pages),
    response: pages[pages.length - 1] ?? null,
    isLoading,
    error,
    loadMore,
    reload,
    refresh,
  };
}

const EMPTY_FILTERS: NoticeFilters = {
  regions: [],
  applicantTypes: [],
  supplyTypes: [],
  agencies: [],
};

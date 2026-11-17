// 공고 스크랩(-778). 목록·검색·상세가 받아 둔 응답의 `bookmarked`를 한꺼번에 고친다.

import type { InfiniteData, QueryClient } from '@tanstack/react-query';

import { noticeDetailKeys } from '@/features/noticeDetail/queryKeys';
import type { NoticeSummaryResponse } from '@/features/noticeDetail/types';

import { noticeKeys } from './queryKeys';
import type { NoticeListResponse } from './types';

/** 받아 둔 A11 쪽들에서 그 공고 카드의 `bookmarked`만 바꾼다. 그 공고가 없는 쪽은 그대로 둔다 */
export function setBookmarkInPages(
  data: InfiniteData<NoticeListResponse> | undefined,
  noticeId: string,
  bookmarked: boolean,
): InfiniteData<NoticeListResponse> | undefined {
  if (!data) {
    return data;
  }
  return {
    ...data,
    pages: data.pages.map((page) =>
      page.items.some((item) => item.noticeId === noticeId)
        ? {
            ...page,
            items: page.items.map((item) =>
              item.noticeId === noticeId ? { ...item, bookmarked } : item,
            ),
          }
        : page,
    ),
  };
}

/**
 * 받아 둔 스크랩 목록 쪽에서 그 공고 카드를 뺀다(-797). 개수도 같이 줄인다.
 * 스크랩을 푼 공고가 스크랩 목록에 남아 있으면 어색해서 바로 뺀다.
 */
export function removeNoticeFromPages(
  data: InfiniteData<NoticeListResponse> | undefined,
  noticeId: string,
): InfiniteData<NoticeListResponse> | undefined {
  if (!data) {
    return data;
  }
  // 받아 둔 쪽 어디에도 없으면 개수도 건드리지 않는다(다른 조건의 목록이다)
  if (!data.pages.some((page) => page.items.some((item) => item.noticeId === noticeId))) {
    return data;
  }
  // 개수는 쪽마다 같은 값이라 모든 쪽에서 함께 줄인다
  return {
    ...data,
    pages: data.pages.map((page) => ({
      ...page,
      totalCount: Math.max(0, page.totalCount - 1),
      items: page.items.filter((item) => item.noticeId !== noticeId),
    })),
  };
}

/**
 * 공고 목록·검색(A11, 모든 조건)과 공고 상세 요약(A14)에 받아 둔 그 공고의 스크랩 상태를 바꾼다.
 * 한 화면에서 바꾸면 다른 화면에 돌아가도 같은 상태로 보인다.
 * 스크랩 목록(-797)에서는 푼 공고를 아예 뺀다. 실패해 되돌릴 때는 목록을 다시 받아 맞춘다.
 */
export function setNoticeBookmarkInCache(
  queryClient: QueryClient,
  noticeId: string,
  bookmarked: boolean,
): void {
  for (const queryKey of [noticeKeys.lists, noticeKeys.searches]) {
    queryClient.setQueriesData<InfiniteData<NoticeListResponse>>({ queryKey }, (data) =>
      setBookmarkInPages(data, noticeId, bookmarked),
    );
  }
  if (!bookmarked) {
    queryClient.setQueriesData<InfiniteData<NoticeListResponse>>(
      { queryKey: noticeKeys.bookmarkLists },
      (data) => removeNoticeFromPages(data, noticeId),
    );
  }
  queryClient.setQueryData<NoticeSummaryResponse>(noticeDetailKeys.summary(noticeId), (summary) =>
    summary ? { ...summary, bookmarked } : summary,
  );
}

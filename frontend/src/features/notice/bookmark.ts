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
 * 공고 목록·검색(A11, 모든 조건)과 공고 상세 요약(A14)에 받아 둔 그 공고의 스크랩 상태를 바꾼다.
 * 한 화면에서 바꾸면 다른 화면에 돌아가도 같은 상태로 보인다.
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
  queryClient.setQueryData<NoticeSummaryResponse>(noticeDetailKeys.summary(noticeId), (summary) =>
    summary ? { ...summary, bookmarked } : summary,
  );
}

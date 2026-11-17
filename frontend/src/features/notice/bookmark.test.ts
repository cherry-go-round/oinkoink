import { QueryClient, type InfiniteData } from '@tanstack/react-query';

import { noticeDetailKeys } from '@/features/noticeDetail/queryKeys';
import type { NoticeSummaryResponse } from '@/features/noticeDetail/types';

import { removeNoticeFromPages, setBookmarkInPages, setNoticeBookmarkInCache } from './bookmark';
import { findMockNoticeList, initialFilters } from './mocks';
import { noticeKeys } from './queryKeys';
import type { NoticeListResponse } from './types';

function createPages(): InfiniteData<NoticeListResponse> {
  return { pages: [findMockNoticeList({ page: 0, size: 3 })], pageParams: [0] };
}

describe('setBookmarkInPages', () => {
  it('그 공고 카드의 bookmarked만 바꾸고 다른 카드는 그대로 둔다', () => {
    const data = createPages();
    const [first, second] = data.pages[0].items;

    const next = setBookmarkInPages(data, second.noticeId, !second.bookmarked);

    expect(next?.pages[0].items[1].bookmarked).toBe(!second.bookmarked);
    expect(next?.pages[0].items[0]).toBe(first);
  });

  it('받아 둔 쪽이 없으면 그대로다', () => {
    expect(setBookmarkInPages(undefined, 'n', true)).toBeUndefined();
  });
});

describe('setNoticeBookmarkInCache', () => {
  it('목록·검색(모든 조건)과 공고 상세 요약을 함께 바꾼다', () => {
    const queryClient = new QueryClient();
    const listKey = ['notices', 'list', 'receiving', { regions: [] }];
    const searchKey = noticeKeys.search('receiving', '강서');
    queryClient.setQueryData(listKey, createPages());
    queryClient.setQueryData(searchKey, createPages());
    const noticeId = createPages().pages[0].items[1].noticeId;
    queryClient.setQueryData(noticeDetailKeys.summary(noticeId), {
      noticeId,
      bookmarked: false,
    } as NoticeSummaryResponse);

    setNoticeBookmarkInCache(queryClient, noticeId, true);

    const pickCard = (key: readonly unknown[]) =>
      queryClient
        .getQueryData<InfiniteData<NoticeListResponse>>(key)
        ?.pages[0].items.find((item) => item.noticeId === noticeId);
    expect(pickCard(listKey)?.bookmarked).toBe(true);
    expect(pickCard(searchKey)?.bookmarked).toBe(true);
    expect(
      queryClient.getQueryData<NoticeSummaryResponse>(noticeDetailKeys.summary(noticeId))
        ?.bookmarked,
    ).toBe(true);
  });

  it('스크랩을 풀면 스크랩 목록 쪽에서는 카드를 뺀다', () => {
    const queryClient = new QueryClient();
    const bookmarkKey = noticeKeys.bookmarkList('receiving', initialFilters);
    queryClient.setQueryData(bookmarkKey, createPages());
    const noticeId = createPages().pages[0].items[0].noticeId;

    setNoticeBookmarkInCache(queryClient, noticeId, false);

    const next = queryClient.getQueryData<InfiniteData<NoticeListResponse>>(bookmarkKey);
    expect(next?.pages[0].items.some((item) => item.noticeId === noticeId)).toBe(false);
  });
});

describe('removeNoticeFromPages', () => {
  it('그 카드를 빼고 개수도 줄인다', () => {
    const data = createPages();
    const target = data.pages[0].items[1];
    const before = data.pages[0].totalCount;

    const next = removeNoticeFromPages(data, target.noticeId);

    expect(next?.pages[0].items.some((item) => item.noticeId === target.noticeId)).toBe(false);
    expect(next?.pages[0].totalCount).toBe(before - 1);
  });

  it('받아 둔 쪽에 없으면 개수도 그대로 둔다', () => {
    const data = createPages();
    expect(removeNoticeFromPages(data, 'not-here')).toBe(data);
    expect(removeNoticeFromPages(undefined, 'n')).toBeUndefined();
  });
});

import { QueryClient, type InfiniteData } from '@tanstack/react-query';

import { noticeDetailKeys } from '@/features/noticeDetail/queryKeys';
import type { NoticeSummaryResponse } from '@/features/noticeDetail/types';

import { setBookmarkInPages, setNoticeBookmarkInCache } from './bookmark';
import { findMockNoticeList } from './mocks';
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
});

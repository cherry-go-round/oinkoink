import { QueryClient, QueryClientProvider, type InfiniteData } from '@tanstack/react-query';
import { act, renderHook } from '@testing-library/react-native';
import type { ReactNode } from 'react';

import { removeNoticeBookmark, saveNoticeBookmark } from '../api';
import { findMockNoticeList } from '../mocks';
import type { NoticeListResponse } from '../types';
import { useNoticeBookmark } from './useNoticeBookmark';

jest.mock('../api', () => ({
  saveNoticeBookmark: jest.fn(),
  removeNoticeBookmark: jest.fn(),
}));

const LIST_KEY = ['notices', 'list', 'receiving', { regions: [] }];

function setup() {
  const queryClient = new QueryClient();
  const data: InfiniteData<NoticeListResponse> = {
    pages: [findMockNoticeList({ page: 0, size: 2 })],
    pageParams: [0],
  };
  queryClient.setQueryData(LIST_KEY, data);
  const onFailure = jest.fn();
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  );
  const { result } = renderHook(() => useNoticeBookmark(onFailure), { wrapper });
  const notice = data.pages[0].items.find((item) => !item.bookmarked)!;
  const readBookmarked = () =>
    queryClient
      .getQueryData<InfiniteData<NoticeListResponse>>(LIST_KEY)
      ?.pages[0].items.find((item) => item.noticeId === notice.noticeId)?.bookmarked;
  return { result, onFailure, notice, readBookmarked };
}

describe('useNoticeBookmark', () => {
  beforeEach(() => jest.clearAllMocks());

  it('누르면 목록의 스크랩을 바로 바꾸고 저장 API를 부른다', async () => {
    jest.mocked(saveNoticeBookmark).mockResolvedValue();
    const { result, onFailure, notice, readBookmarked } = setup();

    await act(async () => {
      result.current.toggleBookmark(notice.noticeId, false);
    });

    expect(saveNoticeBookmark).toHaveBeenCalledWith(notice.noticeId);
    expect(readBookmarked()).toBe(true);
    expect(onFailure).not.toHaveBeenCalled();
  });

  it('실패하면 되돌리고 안내한다', async () => {
    jest.mocked(saveNoticeBookmark).mockRejectedValue(new Error('network'));
    const { result, onFailure, notice, readBookmarked } = setup();

    await act(async () => {
      result.current.toggleBookmark(notice.noticeId, false);
    });

    expect(readBookmarked()).toBe(false);
    expect(onFailure).toHaveBeenCalledWith('스크랩하지 못했어요. 다시 시도해 주세요');
  });

  it('해제는 DELETE API를 부른다', async () => {
    jest.mocked(removeNoticeBookmark).mockResolvedValue();
    const { result, notice } = setup();

    await act(async () => {
      result.current.toggleBookmark(notice.noticeId, true);
    });

    expect(removeNoticeBookmark).toHaveBeenCalledWith(notice.noticeId);
  });
});

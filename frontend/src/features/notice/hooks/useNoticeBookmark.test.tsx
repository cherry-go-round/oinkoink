import { QueryClient, QueryClientProvider, type InfiniteData } from '@tanstack/react-query';
import { act, renderHook } from '@testing-library/react-native';
import type { ReactNode } from 'react';

import { noticeDetailKeys } from '@/features/noticeDetail/queryKeys';

import { removeNoticeBookmark, saveNoticeBookmark } from '../api';
import { findMockNoticeList } from '../mocks';
import type { NoticeListResponse } from '../types';
import { useNoticeBookmark } from './useNoticeBookmark';

jest.mock('../api', () => ({
  saveNoticeBookmark: jest.fn(),
  removeNoticeBookmark: jest.fn(),
}));

const LIST_KEY = ['notices', 'list', 'receiving', { regions: [] }];
const SEARCH_KEY = ['notices', 'search', 'receiving', '행복'];
const BOOKMARK_LIST_KEY = ['notices', 'bookmarkList', 'receiving', { regions: [] }];

/** 밖에서 끝낼 수 있는 요청 */
function createDeferred() {
  let resolve!: () => void;
  const promise = new Promise<void>((done) => {
    resolve = done;
  });
  return { promise, resolve };
}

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
  return { queryClient, data, result, onFailure, notice, readBookmarked };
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

  it('누르기 전에 나간 목록 다시 받기가 늦게 와도 누른 스크랩을 유지한다', async () => {
    jest.mocked(saveNoticeBookmark).mockResolvedValue();
    const { queryClient, data, result, notice, readBookmarked } = setup();
    // 누르기 전 서버 상태(스크랩 안 함)를 담은 응답이 누른 뒤에 도착한다
    const lateRefetch = queryClient
      .fetchQuery({
        queryKey: LIST_KEY,
        queryFn: () => new Promise((done) => setTimeout(() => done(data), 50)),
      })
      .catch(() => undefined);

    await act(async () => {
      result.current.toggleBookmark(notice.noticeId, false);
    });
    await act(async () => {
      await lateRefetch;
      await new Promise((done) => setTimeout(done, 100));
    });

    expect(saveNoticeBookmark).toHaveBeenCalledWith(notice.noticeId);
    expect(readBookmarked()).toBe(true);
  });

  it.each([
    ['성공', () => jest.mocked(saveNoticeBookmark).mockResolvedValue()],
    ['실패', () => jest.mocked(saveNoticeBookmark).mockRejectedValue(new Error('network'))],
  ])('요청이 %s하면 목록·검색·스크랩 목록·상세 요약을 다시 받게 표시한다', async (_, mockSave) => {
    mockSave();
    const { queryClient, data, result, notice } = setup();
    const summaryKey = noticeDetailKeys.summary(notice.noticeId);
    queryClient.setQueryData(SEARCH_KEY, data);
    queryClient.setQueryData(BOOKMARK_LIST_KEY, data);
    queryClient.setQueryData(summaryKey, { noticeId: notice.noticeId, bookmarked: false });

    await act(async () => {
      result.current.toggleBookmark(notice.noticeId, false);
    });

    for (const queryKey of [LIST_KEY, SEARCH_KEY, BOOKMARK_LIST_KEY, summaryKey]) {
      expect(queryClient.getQueryState(queryKey)?.isInvalidated).toBe(true);
    }
  });

  it('다른 공고 요청이 남아 있으면 마지막 요청이 끝날 때 다시 받게 표시한다', async () => {
    const first = createDeferred();
    const second = createDeferred();
    jest
      .mocked(saveNoticeBookmark)
      .mockReturnValueOnce(first.promise)
      .mockReturnValueOnce(second.promise);
    const { queryClient, data, result } = setup();
    const [a, b] = data.pages[0].items;

    await act(async () => {
      result.current.toggleBookmark(a.noticeId, false);
      result.current.toggleBookmark(b.noticeId, false);
    });
    await act(async () => {
      first.resolve();
    });
    expect(queryClient.getQueryState(LIST_KEY)?.isInvalidated).toBe(false);

    await act(async () => {
      second.resolve();
    });
    expect(queryClient.getQueryState(LIST_KEY)?.isInvalidated).toBe(true);
  });
});

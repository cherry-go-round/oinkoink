import { requestApi } from '@/api/client';

import { listBookmarkedNotices } from './api';
import {
  findMockBookmarkedNoticeList,
  initialFilters,
  isMockNoticeBookmarked,
  setMockNoticeBookmark,
} from './mocks';

jest.mock('@/api/client', () => ({ requestApi: jest.fn() }));

const request = jest.mocked(requestApi);

beforeEach(() => {
  request.mockReset();
  request.mockResolvedValue({ items: [] });
});

test('스크랩 목록은 A11과 같은 조건을 스크랩 주소로 보낸다', async () => {
  await listBookmarkedNotices('receiving', { ...initialFilters, agencies: ['LH'] }, 1);

  expect(request).toHaveBeenCalledWith('GET', '/me/notice-bookmarks', {
    query: expect.objectContaining({
      receiptStatus: ['OPEN'],
      agency: ['LH'],
      page: 1,
      size: 20,
    }),
  });
});

describe('findMockBookmarkedNoticeList', () => {
  it('스크랩한 공고만 최근 담은 순으로 준다', () => {
    const first = findMockBookmarkedNoticeList({});
    const seeded = first.items[0]?.noticeId;
    expect(seeded).toBeDefined();
    expect(first.items.every((item) => item.bookmarked)).toBe(true);

    // 새로 담은 공고가 맨 앞에 온다
    const added = 'gh-dasan-happy';
    const wasBookmarked = isMockNoticeBookmarked(added);
    setMockNoticeBookmark(added, true);
    try {
      const next = findMockBookmarkedNoticeList({});
      expect(next.items[0]?.noticeId).toBe(added);
      expect(next.totalCount).toBe(first.totalCount + 1);
    } finally {
      setMockNoticeBookmark(added, wasBookmarked);
    }
  });

  it('접수 상태·기관 조건을 그대로 적용한다', () => {
    const all = findMockBookmarkedNoticeList({});
    const closedOnly = findMockBookmarkedNoticeList({ receiptStatus: ['CLOSED'] });

    expect(closedOnly.totalCount).toBeLessThanOrEqual(all.totalCount);
    expect(closedOnly.items.every((item) => item.receipt.status === 'CLOSED')).toBe(true);
  });

  it('조건을 걸어도 전체 스크랩 수는 그대로 알려 준다', () => {
    const all = findMockBookmarkedNoticeList({});
    const narrowed = findMockBookmarkedNoticeList({ agency: ['GH'] });

    expect(all.bookmarkTotalCount).toBe(all.totalCount);
    expect(narrowed.bookmarkTotalCount).toBe(all.bookmarkTotalCount);
  });
});

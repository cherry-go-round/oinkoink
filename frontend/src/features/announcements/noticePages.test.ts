import { getNextNoticePage, joinNoticePages } from './noticePages';
import type { NoticeListItem, NoticeListResponse } from './types';

function page(pageNumber: number, hasNext: boolean, ids: string[]): NoticeListResponse {
  return {
    asOf: '2026-11-05T09:00:00+09:00',
    page: pageNumber,
    size: 20,
    hasNext,
    totalCount: 0,
    regionUnknownCount: 0,
    resultFilter: { available: false, unavailableReason: 'NOT_EVALUATED' },
    items: ids.map((noticeId) => ({ noticeId }) as NoticeListItem),
  };
}

describe('공고 목록 쪽 넘김', () => {
  test('다음 쪽이 있으면 다음 쪽 번호, 마지막 쪽이면 undefined', () => {
    expect(getNextNoticePage(page(0, true, ['a']))).toBe(1);
    expect(getNextNoticePage(page(2, true, ['a']))).toBe(3);
    expect(getNextNoticePage(page(3, false, ['a']))).toBeUndefined();
  });

  test('받은 쪽을 차례로 이어 붙인다', () => {
    const items = joinNoticePages([page(0, true, ['a', 'b']), page(1, false, ['c'])]);
    expect(items.map((item) => item.noticeId)).toEqual(['a', 'b', 'c']);
    expect(joinNoticePages([])).toEqual([]);
  });
});

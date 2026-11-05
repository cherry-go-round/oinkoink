import { getDefaultSearchTab, isSearchEmpty } from './noticeSearch';

const counts = (beforeReceipt: number | null, receiving: number | null, closed: number | null) => ({
  beforeReceipt,
  receiving,
  closed,
});

describe('검색 결과를 처음 열 탭', () => {
  test.each([
    ['접수 중이 있으면 접수 중', counts(2, 1, 3), 'receiving'],
    ['건수를 아직 모르면 접수 중', counts(null, null, null), 'receiving'],
    ['접수 중이 0건이면 접수 전', counts(2, 0, 3), 'beforeReceipt'],
    ['접수 중·접수 전이 0건이면 접수 마감', counts(0, 0, 3), 'closed'],
    ['모두 0건이면 접수 중', counts(0, 0, 0), 'receiving'],
  ])('%s', (_, value, expected) => {
    expect(getDefaultSearchTab(value)).toBe(expected);
  });
});

test('세 탭이 모두 0건일 때만 결과 없음이다', () => {
  expect(isSearchEmpty(counts(0, 0, 0))).toBe(true);
  expect(isSearchEmpty(counts(0, 0, null))).toBe(false);
  expect(isSearchEmpty(counts(0, 1, 0))).toBe(false);
});

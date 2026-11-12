import { addRecentSearch, parseRecentSearches, removeRecentSearch } from './recentSearches';

/** 최근 검색어 최대 개수 */
const MAX_RECENT_SEARCHES = 10;

describe('최근 검색어', () => {
  test('앞뒤 공백을 빼고 맨 앞에 더한다', () => {
    expect(addRecentSearch(['다산역'], '  행복주택 ')).toEqual(['행복주택', '다산역']);
  });

  test('빈 검색어는 더하지 않는다', () => {
    expect(addRecentSearch(['다산역'], '   ')).toEqual(['다산역']);
  });

  test('이미 있는 검색어는 맨 앞으로 옮긴다', () => {
    expect(addRecentSearch(['다산역', '행복주택', '수원'], '행복주택')).toEqual([
      '행복주택',
      '다산역',
      '수원',
    ]);
  });

  test(`${MAX_RECENT_SEARCHES}개를 넘으면 오래된 것부터 버린다`, () => {
    const searches = Array.from({ length: MAX_RECENT_SEARCHES }, (_, index) => `검색어${index}`);
    const next = addRecentSearch(searches, '새 검색어');
    expect(next).toHaveLength(MAX_RECENT_SEARCHES);
    expect(next[0]).toBe('새 검색어');
    expect(next).not.toContain(`검색어${MAX_RECENT_SEARCHES - 1}`);
  });

  test('하나를 지운다', () => {
    expect(removeRecentSearch(['행복주택', '다산역'], '행복주택')).toEqual(['다산역']);
  });

  test.each([null, '', '{깨진', '{"a":1}', '[1,"행복주택"]'])(
    '저장값 %p는 읽을 수 있는 문자열만 남긴다',
    (stored) => {
      const result = parseRecentSearches(stored);
      expect(result.every((item) => typeof item === 'string')).toBe(true);
      expect(result).toEqual(stored === '[1,"행복주택"]' ? ['행복주택'] : []);
    },
  );
});

// 공고 검색의 최근 검색어. 기기에만 저장하고(hooks/useRecentSearches) 서버로 보내지 않는다.

/** 기기에 남기는 최근 검색어 수 */
export const MAX_RECENT_SEARCHES = 10;

/** 검색어를 맨 앞에 더한다. 앞뒤 공백을 빼고, 이미 있으면 맨 앞으로 옮기며, 오래된 것부터 버린다. */
export function addRecentSearch(searches: readonly string[], keyword: string): string[] {
  const trimmed = keyword.trim();
  if (trimmed === '') {
    return [...searches];
  }
  return [trimmed, ...searches.filter((search) => search !== trimmed)].slice(
    0,
    MAX_RECENT_SEARCHES,
  );
}

/** 검색어 하나를 지운다. */
export function removeRecentSearch(searches: readonly string[], keyword: string): string[] {
  return searches.filter((search) => search !== keyword);
}

/** 저장해 둔 값을 읽는다. 없거나 깨진 값이면 빈 목록이다. */
export function parseRecentSearches(stored: string | null): string[] {
  if (!stored) {
    return [];
  }
  try {
    const value: unknown = JSON.parse(stored);
    return Array.isArray(value)
      ? value
          .filter((item): item is string => typeof item === 'string')
          .slice(0, MAX_RECENT_SEARCHES)
      : [];
  } catch {
    return [];
  }
}

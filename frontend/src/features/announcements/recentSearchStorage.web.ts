const KEY = 'announcements.recent-searches.v1';

export async function readRecentSearches(): Promise<string | null> {
  return window.localStorage.getItem(KEY);
}

export async function writeRecentSearches(value: string): Promise<void> {
  window.localStorage.setItem(KEY, value);
}

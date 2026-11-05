import * as SecureStore from 'expo-secure-store';

const KEY = 'announcements.recent-searches.v1';

export function readRecentSearches(): Promise<string | null> {
  return SecureStore.getItemAsync(KEY);
}

export function writeRecentSearches(value: string): Promise<void> {
  return SecureStore.setItemAsync(KEY, value);
}

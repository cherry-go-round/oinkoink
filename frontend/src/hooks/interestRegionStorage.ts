import * as SecureStore from 'expo-secure-store';

const KEY = 'home.interest-regions.v1';

export function readInterestRegions(): Promise<string | null> {
  return SecureStore.getItemAsync(KEY);
}

export function writeInterestRegions(value: string): Promise<void> {
  return SecureStore.setItemAsync(KEY, value);
}

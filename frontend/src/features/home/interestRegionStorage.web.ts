const KEY = 'home.interest-regions.v1';

export async function readInterestRegions(): Promise<string | null> {
  return window.localStorage.getItem(KEY);
}

export async function writeInterestRegions(value: string): Promise<void> {
  window.localStorage.setItem(KEY, value);
}

import * as SecureStore from 'expo-secure-store';

// 알림 동의 시트를 이 기기에서 이미 보였는지. 한 번 보이면 고른 것과 관계없이 다시 띄우지 않는다.
const KEY = 'notification.consent-sheet-shown.v1';

export async function readConsentSheetShown(): Promise<boolean> {
  return (await SecureStore.getItemAsync(KEY)) === 'true';
}

export function writeConsentSheetShown(): Promise<void> {
  return SecureStore.setItemAsync(KEY, 'true');
}

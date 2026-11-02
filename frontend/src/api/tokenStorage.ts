// 기기 저장소(Android Keystore로 암호화). 웹은 tokenStorage.web.ts를 쓴다.
// 키는 영문·숫자·`.`·`-`·`_`만 쓴다(SecureStore 제약).

import * as SecureStore from 'expo-secure-store';

export function getStoredValue(key: string): Promise<string | null> {
  return SecureStore.getItemAsync(key);
}

export function setStoredValue(key: string, value: string): Promise<void> {
  return SecureStore.setItemAsync(key, value);
}

export function deleteStoredValue(key: string): Promise<void> {
  return SecureStore.deleteItemAsync(key);
}

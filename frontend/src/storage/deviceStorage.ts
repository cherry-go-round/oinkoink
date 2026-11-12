// 기기 저장소(Android Keystore로 암호화). 웹은 deviceStorage.web.ts를 쓴다.
// 키는 영문·숫자·`.`·`-`·`_`만 쓴다(SecureStore 제약). 키를 바꾸면 이미 저장된 값을 읽지 못한다.
// 읽기·쓰기·삭제에 실패하면 오류를 던진다. 실패를 어떻게 다룰지는 부르는 쪽이 정한다.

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

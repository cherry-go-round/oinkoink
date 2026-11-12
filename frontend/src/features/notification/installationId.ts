// 앱 설치별 무작위 UUID(API 명세 「FUT-01 푸시 토큰·설정 계약」). 토큰이 바뀌어도 같은 id로 다시 등록한다.
// 재설치·앱 데이터 삭제로 저장소가 비면 새 id가 생긴다.

import * as Crypto from 'expo-crypto';

import { getStoredValue, setStoredValue } from '@/storage/deviceStorage';

const INSTALLATION_ID_KEY = 'notification.installation-id.v1';

/** 저장해 둔 설치 id. 없으면 새로 만들어 저장한다. */
export async function getInstallationId(): Promise<string> {
  const storedId = await getStoredValue(INSTALLATION_ID_KEY);
  if (storedId) {
    return storedId;
  }
  const installationId = Crypto.randomUUID();
  await setStoredValue(INSTALLATION_ID_KEY, installationId);
  return installationId;
}

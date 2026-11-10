// 푸시 기기 등록(FUT-01, BE -598). 해제는 로그아웃 요청 안에서 서버가 한다.

import { requestApiWithoutData } from '@/api/client';

import type { PushDeviceRequest } from './types';

/** 이 설치의 Expo 토큰을 등록하거나 갱신한다. 응답에 data가 없다. */
export function replacePushDevice(installationId: string, body: PushDeviceRequest): Promise<void> {
  return requestApiWithoutData('PUT', `/me/push-devices/${encodeURIComponent(installationId)}`, {
    body,
  });
}

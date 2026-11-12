// 알림 설정 조회·저장(FUT-01, BE -599)과 푸시 기기 등록(FUT-01, BE -598).

import { requestApi, requestApiWithoutData } from '@/api/client';

import type {
  NotificationChoices,
  NotificationPreferences,
  NotificationPreferencesRequest,
  PushDeviceRequest,
} from './types';

export function getNotificationPreferences(): Promise<NotificationPreferences> {
  return requestApi<NotificationPreferences>('GET', '/me/notification-preferences');
}

/** 두 항목 전체를 저장한다. 「공고 변경」은 하지 않아 늘 false로 보낸다. */
export function replaceNotificationPreferences(
  choices: NotificationChoices,
): Promise<NotificationPreferences> {
  const body: NotificationPreferencesRequest = { ...choices, noticeChange: false };
  return requestApi<NotificationPreferences>('PUT', '/me/notification-preferences', { body });
}

/** 이 설치의 Expo 토큰을 등록하거나 갱신한다. 응답에 data가 없다. 해제는 로그아웃 요청 안에서 서버가 한다. */
export function replacePushDevice(installationId: string, body: PushDeviceRequest): Promise<void> {
  return requestApiWithoutData('PUT', `/me/push-devices/${encodeURIComponent(installationId)}`, {
    body,
  });
}

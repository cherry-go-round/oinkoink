// 알림 설정 조회·저장(FUT-01, BE -599).

import { requestApi } from '@/api/client';

import type {
  NotificationChoices,
  NotificationPreferences,
  NotificationPreferencesRequest,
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

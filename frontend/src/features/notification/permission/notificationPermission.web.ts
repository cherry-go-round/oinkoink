import type { NotificationPermission } from '../types';

// 웹 앱은 푸시를 받지 않는다. 화면 확인용으로 늘 허용으로 둔다.

export async function getNotificationPermission(): Promise<NotificationPermission> {
  return 'granted';
}

export async function requestNotificationPermission(): Promise<NotificationPermission> {
  return 'granted';
}

export async function openNotificationSettings(): Promise<void> {}

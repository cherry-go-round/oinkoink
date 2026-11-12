import * as Notifications from 'expo-notifications';
import { Linking } from 'react-native';

import { toNotificationPermission } from './permissionStatus';
import type { NotificationPermission } from '../types';

/** 지금 기기 알림 권한. 묻지 않는다. */
export async function getNotificationPermission(): Promise<NotificationPermission> {
  return toNotificationPermission(await Notifications.getPermissionsAsync());
}

/** OS 권한 창을 띄운다. 이미 거절해 다시 물을 수 없으면 창 없이 거절이 돌아온다. */
export async function requestNotificationPermission(): Promise<NotificationPermission> {
  return toNotificationPermission(await Notifications.requestPermissionsAsync());
}

/** 기기 설정의 이 앱 화면을 연다(Figma 04 「설정 열기」). */
export function openNotificationSettings(): Promise<void> {
  return Linking.openSettings();
}

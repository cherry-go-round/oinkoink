// 웹 앱은 푸시를 받지 않는다. 같은 모양으로 아무것도 하지 않는다.

import type { PushNotificationData } from '../types';
import type { ReceivedNotification } from './receivedNotifications';

export function showNotificationsInForeground(): void {}

export function addPushTokenChangeListener(_listener: () => void): () => void {
  return () => {};
}

export function addNotificationOpenListener(
  _listener: (data: PushNotificationData) => void,
): () => void {
  return () => {};
}

export function addReceivedNotificationListener(
  _listener: (items: ReceivedNotification[]) => void,
): () => void {
  return () => {};
}

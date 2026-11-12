// expo-notifications 이벤트를 앱에서 쓰는 모양으로 감싼다. 웹은 pushNotificationEvents.web.ts를 쓴다.

import * as Notifications from 'expo-notifications';
import { AppState } from 'react-native';

import { createReceivedNotification, type ReceivedNotification } from './receivedNotifications';
import { isRemotePushAvailable } from './remotePush';
import type { PushNotificationData } from '../types';

/** 앱을 쓰는 중에 온 알림도 화면 위 배너·알림 목록에 보인다(11/11 결정). */
export function showNotificationsInForeground(): void {
  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowBanner: true,
      shouldShowList: true,
      shouldPlaySound: true,
      shouldSetBadge: false,
    }),
  });
}

/** 토큰 이벤트로 마지막에 본 기기 토큰. 리스너를 다시 붙여도 이어 쓴다. */
let lastDevicePushToken: string | null = null;

/**
 * 기기 푸시 토큰이 바뀌면 부른다. 지우는 함수를 돌려준다. Android Expo Go에서는 붙이지 않는다.
 * Android는 토큰을 받을 때마다 같은 토큰이어도 이벤트를 낸다. 등록도 토큰을 받으므로
 * 같은 토큰이면 부르지 않는다(부르면 등록 → 이벤트 → 등록이 끝없이 돈다, -696).
 */
export function addPushTokenChangeListener(listener: () => void): () => void {
  if (!isRemotePushAvailable()) {
    return () => undefined;
  }
  const subscription = Notifications.addPushTokenListener((token) => {
    const tokenText = String(token.data);
    if (tokenText === lastDevicePushToken) {
      return;
    }
    lastDevicePushToken = tokenText;
    listener();
  });
  return () => subscription.remove();
}

/**
 * 알림을 누르면 그 `data`로 부른다. 앱이 꺼져 있다가 알림으로 열렸으면 붙이자마자 한 번 부른다.
 * 처리한 응답은 지워 다시 붙여도 같은 알림으로 두 번 부르지 않는다. 지우는 함수를 돌려준다.
 */
export function addNotificationOpenListener(
  listener: (data: PushNotificationData) => void,
): () => void {
  function handleResponse(response: Notifications.NotificationResponse) {
    Notifications.clearLastNotificationResponse();
    listener(response.notification.request.content.data ?? {});
  }
  const lastResponse = Notifications.getLastNotificationResponse();
  if (lastResponse) {
    handleResponse(lastResponse);
  }
  const subscription = Notifications.addNotificationResponseReceivedListener(handleResponse);
  return () => subscription.remove();
}

function toReceivedNotifications(
  notifications: readonly Notifications.Notification[],
): ReceivedNotification[] {
  return notifications.flatMap((notification) => {
    const { content, identifier } = notification.request;
    const item = createReceivedNotification({
      identifier,
      title: content.title,
      body: content.body,
      date: notification.date,
      data: content.data,
    });
    return item ? [item] : [];
  });
}

/**
 * 이 기기가 받은 알림을 모아 부른다(알림 목록, -732). 지우는 함수를 돌려준다.
 * 앱을 쓰는 중에 온 알림, 누른 알림, 앱을 켜거나 다시 앞으로 올 때 알림창에 남아 있는 알림을 모은다.
 * 앱이 꺼져 있을 때 와서 알림창에서 지운 알림은 기기가 앱을 깨우지 않아 모을 수 없다.
 * `addNotificationOpenListener`가 마지막으로 누른 알림을 지우므로, 그보다 먼저 붙인다.
 */
export function addReceivedNotificationListener(
  listener: (items: ReceivedNotification[]) => void,
): () => void {
  if (!isRemotePushAvailable()) {
    return () => undefined;
  }
  function collect(notifications: readonly Notifications.Notification[]) {
    const items = toReceivedNotifications(notifications);
    if (items.length > 0) {
      listener(items);
    }
  }
  function collectPresented() {
    Notifications.getPresentedNotificationsAsync()
      .then(collect)
      .catch(() => undefined);
  }
  const lastResponse = Notifications.getLastNotificationResponse();
  if (lastResponse) {
    collect([lastResponse.notification]);
  }
  collectPresented();
  const subscriptions = [
    Notifications.addNotificationReceivedListener((notification) => collect([notification])),
    Notifications.addNotificationResponseReceivedListener((response) =>
      collect([response.notification]),
    ),
    AppState.addEventListener('change', (state) => {
      if (state === 'active') {
        collectPresented();
      }
    }),
  ];
  return () => subscriptions.forEach((subscription) => subscription.remove());
}

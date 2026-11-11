// expo-notifications 이벤트를 앱에서 쓰는 모양으로 감싼다. 웹은 pushNotificationEvents.web.ts를 쓴다.

import * as Notifications from 'expo-notifications';

import { isRemotePushAvailable } from './remotePush';
import type { PushNotificationData } from './types';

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

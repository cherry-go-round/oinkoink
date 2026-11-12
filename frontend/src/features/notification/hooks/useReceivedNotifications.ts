import { useEffect, useSyncExternalStore } from 'react';

import { addReceivedNotificationListener } from '../push/pushNotificationEvents';
import {
  addReceivedNotificationsToStore,
  deleteReceivedNotifications,
  getReceivedNotifications,
  subscribeReceivedNotifications,
} from '../push/receivedNotificationStore';
import type { ReceivedNotification } from '../push/receivedNotifications';

/** 이 기기에서 받은 알림 목록(최신순). 기기 저장값을 읽기 전에는 빈 목록이다. */
export function useReceivedNotifications(): readonly ReceivedNotification[] {
  return useSyncExternalStore(
    subscribeReceivedNotifications,
    getReceivedNotifications,
    getReceivedNotifications,
  );
}

/**
 * 받은 알림을 기기에 모은다(-732). 앱 맨 위에서 한 번 쓴다.
 * 앱이 알림으로 켜진 경우 로그인 확인 전에 알림이 오므로 로그인 상태와 상관없이 붙여 둔다.
 * 로그아웃·세션 만료로 로그인 전이 되면 목록을 지운다.
 * 누른 알림을 놓치지 않게 `useNotificationOpen`보다 먼저 부른다.
 */
export function useReceivedNotificationCollector(isSignedOut: boolean) {
  useEffect(
    () =>
      addReceivedNotificationListener((items) => {
        void addReceivedNotificationsToStore(items);
      }),
    [],
  );

  useEffect(() => {
    if (isSignedOut) {
      void deleteReceivedNotifications();
    }
  }, [isSignedOut]);
}

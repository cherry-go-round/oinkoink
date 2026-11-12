import { useEffect, useState } from 'react';
import { AppState } from 'react-native';

import { getNotificationPermission } from '../permission/notificationPermission';
import type { NotificationPermission } from '../types';

/**
 * 기기 알림 권한. 화면에 들어올 때와, 기기 설정에 다녀와 앱으로 돌아올 때 다시 읽는다.
 * 읽기 전에는 null이다.
 */
export function useNotificationPermission() {
  const [permission, setPermission] = useState<NotificationPermission | null>(null);

  useEffect(() => {
    let isActive = true;
    function readPermission() {
      getNotificationPermission()
        // 읽지 못하면 묻지 않은 것으로 본다. 켤 때 다시 묻는다.
        .catch((): NotificationPermission => 'undetermined')
        .then((next) => {
          if (isActive) {
            setPermission(next);
          }
        });
    }
    readPermission();
    const subscription = AppState.addEventListener('change', (status) => {
      if (status === 'active') {
        readPermission();
      }
    });
    return () => {
      isActive = false;
      subscription.remove();
    };
  }, []);

  return { permission, setPermission };
}

import type { NotificationPermission } from '../types';

interface PermissionResponseLike {
  status: 'granted' | 'denied' | 'undetermined';
  canAskAgain: boolean;
}

/**
 * expo-notifications 권한 응답을 화면 상태로 바꾼다.
 * 안드로이드 13 이상은 한 번도 묻지 않았어도 `denied`를 주므로, 다시 물을 수 있으면 아직 묻지 않은 것으로 본다.
 */
export function toNotificationPermission(response: PermissionResponseLike): NotificationPermission {
  if (response.status === 'granted') {
    return 'granted';
  }
  if (response.status === 'denied' && !response.canAskAgain) {
    return 'denied';
  }
  return 'undetermined';
}

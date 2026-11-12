// 받은 알림 목록의 기기 저장(-732). 앱 전체에서 한 목록을 함께 쓴다.
// 편의 기능이라 읽기·저장이 실패해도 알리지 않고 화면의 목록만 쓴다(최근 검색어와 같다).

import { deleteStoredValue, getStoredValue, setStoredValue } from '@/storage/deviceStorage';

import {
  addReceivedNotifications,
  parseReceivedNotifications,
  type ReceivedNotification,
} from './receivedNotifications';

const RECEIVED_NOTIFICATIONS_KEY = 'notification.received.v1';

let receivedNotifications: readonly ReceivedNotification[] = [];
let loadPromise: Promise<void> | null = null;
const listeners = new Set<() => void>();

function notifyListeners() {
  listeners.forEach((listener) => listener());
}

/** 처음 한 번만 기기 저장값을 읽는다. 읽는 동안 받은 알림은 읽은 목록에 더한다. */
function loadReceivedNotifications(): Promise<void> {
  loadPromise ??= getStoredValue(RECEIVED_NOTIFICATIONS_KEY)
    .then((stored) => {
      receivedNotifications = addReceivedNotifications(
        parseReceivedNotifications(stored),
        receivedNotifications,
      );
      notifyListeners();
    })
    .catch(() => undefined);
  return loadPromise;
}

/** 받은 알림을 목록에 더하고 저장한다. 이미 있는 알림뿐이면 저장하지 않는다. */
export async function addReceivedNotificationsToStore(
  items: readonly ReceivedNotification[],
): Promise<void> {
  await loadReceivedNotifications();
  const next = addReceivedNotifications(receivedNotifications, items);
  if (next === receivedNotifications) {
    return;
  }
  receivedNotifications = next;
  notifyListeners();
  await setStoredValue(RECEIVED_NOTIFICATIONS_KEY, JSON.stringify(next)).catch(() => undefined);
}

/** 목록을 비우고 저장값을 지운다. 로그아웃하면 부른다(다음 회원에게 보이지 않게). */
export async function deleteReceivedNotifications(): Promise<void> {
  await loadReceivedNotifications();
  receivedNotifications = [];
  notifyListeners();
  await deleteStoredValue(RECEIVED_NOTIFICATIONS_KEY).catch(() => undefined);
}

/** `useSyncExternalStore`용. 붙으면 저장값을 읽기 시작한다. */
export function subscribeReceivedNotifications(listener: () => void): () => void {
  listeners.add(listener);
  void loadReceivedNotifications();
  return () => {
    listeners.delete(listener);
  };
}

export function getReceivedNotifications(): readonly ReceivedNotification[] {
  return receivedNotifications;
}

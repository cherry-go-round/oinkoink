// 이 기기에서 받은 알림 목록(FUT-01 알림 목록, -732). 서버 목록 없이 기기에만 저장한다(11/12 결정).

import { formatMonthDotDayWeekday, getTodayDateKey } from '@/utils/date';

import type { PushNotificationData } from '../types';

/** 목록에 남기는 최대 개수. 넘으면 오래된 것부터 버린다. */
export const RECEIVED_NOTIFICATION_LIMIT = 50;

/** 받은 알림 한 건. */
export interface ReceivedNotification {
  /** 기기 알림 요청 id. 같은 알림을 여러 경로로 받아도 한 번만 남긴다 */
  id: string;
  title: string;
  body: string;
  /** 받은 시각(ISO) */
  receivedAt: string;
  /** 푸시 `data`. 누르면 이 값으로 열 화면을 정한다 */
  data: PushNotificationData;
}

/** expo-notifications 알림에서 목록에 필요한 값. */
export interface DeviceNotificationContent {
  identifier: string;
  title: string | null;
  body: string | null;
  /** 받은 시각(ms) */
  date: number;
  data: PushNotificationData | null | undefined;
}

/** 기기 알림을 목록 한 건으로 바꾼다. 제목이 없거나 시각이 잘못됐으면 null(목록에 넣지 않는다). */
export function createReceivedNotification(
  content: DeviceNotificationContent,
): ReceivedNotification | null {
  const title = content.title?.trim();
  const receivedAt = new Date(content.date);
  if (!content.identifier || !title || Number.isNaN(receivedAt.getTime())) {
    return null;
  }
  return {
    id: content.identifier,
    title,
    body: content.body?.trim() ?? '',
    receivedAt: receivedAt.toISOString(),
    data: content.data ?? {},
  };
}

/**
 * 목록에 알림을 더한다. 이미 있는 id는 그대로 두고, 받은 시각 최신순으로 최대 50개만 남긴다.
 * 새로 더한 것이 없으면 처음 목록을 그대로 돌려준다(저장을 건너뛰게).
 */
export function addReceivedNotifications(
  list: readonly ReceivedNotification[],
  items: readonly ReceivedNotification[],
): readonly ReceivedNotification[] {
  const ids = new Set(list.map((item) => item.id));
  const added = items.filter((item) => {
    if (ids.has(item.id)) {
      return false;
    }
    ids.add(item.id);
    return true;
  });
  if (added.length === 0) {
    return list;
  }
  return [...list, ...added]
    .sort((a, b) => b.receivedAt.localeCompare(a.receivedAt))
    .slice(0, RECEIVED_NOTIFICATION_LIMIT);
}

function isReceivedNotification(value: unknown): value is ReceivedNotification {
  if (typeof value !== 'object' || value === null) {
    return false;
  }
  const item = value as Record<string, unknown>;
  return (
    typeof item.id === 'string' &&
    typeof item.title === 'string' &&
    typeof item.body === 'string' &&
    typeof item.receivedAt === 'string' &&
    typeof item.data === 'object' &&
    item.data !== null
  );
}

/** 저장값을 목록으로 읽는다. 없거나 깨졌으면 빈 목록, 모양이 틀린 항목은 뺀다. */
export function parseReceivedNotifications(stored: string | null): readonly ReceivedNotification[] {
  if (!stored) {
    return [];
  }
  try {
    const parsed: unknown = JSON.parse(stored);
    return Array.isArray(parsed)
      ? addReceivedNotifications([], parsed.filter(isReceivedNotification))
      : [];
  } catch {
    return [];
  }
}

/** 받은 시각. 오늘이면 「오늘 09:00」, 아니면 「11.09 (월)」(Figma 10 알림 목록 ④). */
export function formatReceivedTime(receivedAt: string, now: Date = new Date()): string {
  const received = new Date(receivedAt);
  const receivedDate = getTodayDateKey(received);
  if (receivedDate === getTodayDateKey(now)) {
    const hours = String(received.getHours()).padStart(2, '0');
    const minutes = String(received.getMinutes()).padStart(2, '0');
    return `오늘 ${hours}:${minutes}`;
  }
  return formatMonthDotDayWeekday(receivedDate);
}

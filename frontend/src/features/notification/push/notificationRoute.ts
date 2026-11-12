// 푸시 `data`를 열 화면 주소로 바꾼다(FUT-01). 정책상 세 종류 모두 신청 기록 상세로 간다(docs/notification-policy.md).

import type { PushNotificationData } from '../types';

const SUPPORTED_VERSION = 1;
const OPENABLE_TYPES: readonly string[] = [
  'APPLICATION_DEADLINE',
  'DOCUMENT_DEADLINE',
  'STATUS_CONFIRMATION',
];

/** 열 화면 주소. 모르는 version·종류이거나 신청 기록 id가 없으면 null(지금 화면 그대로). */
export function getNotificationPath(data: PushNotificationData | null | undefined): string | null {
  if (!data || Number(data.version) !== SUPPORTED_VERSION) {
    return null;
  }
  if (typeof data.type !== 'string' || !OPENABLE_TYPES.includes(data.type)) {
    return null;
  }
  const { applicationId } = data;
  if (
    (typeof applicationId !== 'string' && typeof applicationId !== 'number') ||
    applicationId === ''
  ) {
    return null;
  }
  return `/applications/${encodeURIComponent(String(applicationId))}`;
}

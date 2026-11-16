// 푸시 `data`를 열 화면 주소로 바꾼다(FUT-01, docs/notification-policy.md).
// 신청 상세는 -821에서 없앴다: 서류 마감은 할 일 화면 「서류」 탭, 신청 마감은 할 일 화면,
// 상태 확인은 상태 확인 팝업(07-5)이 뜨는 홈으로 간다.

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
  if (data.type === 'STATUS_CONFIRMATION') {
    return '/';
  }
  const tasksPath = `/applications/${encodeURIComponent(String(applicationId))}/tasks`;
  return data.type === 'DOCUMENT_DEADLINE' ? `${tasksPath}?tab=documents` : tasksPath;
}

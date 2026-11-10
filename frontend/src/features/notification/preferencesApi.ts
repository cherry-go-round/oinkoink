import type { NotificationChoices, NotificationPreferences } from './types';

// 설정 조회·저장 자리. -592는 화면·상태만 만들어 앱 메모리에 둔다.
// TODO(S15P31A303-559): `GET`·`PUT /api/me/notification-preferences`로 바꾼다.

const UNSELECTED_PREFERENCES: NotificationPreferences = {
  selectionCompleted: false,
  applicationSchedule: false,
  documentDeadline: false,
  noticeChange: false,
};

let savedPreferences = UNSELECTED_PREFERENCES;

export async function getNotificationPreferences(): Promise<NotificationPreferences> {
  return savedPreferences;
}

/** 두 항목 전체를 저장한다. 「공고 변경」은 하지 않아 늘 false로 보낸다. */
export async function replaceNotificationPreferences(
  choices: NotificationChoices,
): Promise<NotificationPreferences> {
  savedPreferences = { selectionCompleted: true, ...choices, noticeChange: false };
  return savedPreferences;
}

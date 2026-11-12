// 알림 설정 mock(FUT-01). mock 모드에서 api/mocks가 이 값으로 답하고, 실 API 모드에서는 쓰지 않는다.
// 서버처럼 첫 조회는 미선택이고, 저장하면 모두 꺼도 선택 완료가 된다.

import type { NotificationPreferences, NotificationPreferencesRequest } from './types';

let mockPreferences: NotificationPreferences = {
  selectionCompleted: false,
  applicationSchedule: false,
  documentDeadline: false,
  noticeChange: false,
};

export function getMockNotificationPreferences(): NotificationPreferences {
  return mockPreferences;
}

export function replaceMockNotificationPreferences(
  request: NotificationPreferencesRequest,
): NotificationPreferences {
  mockPreferences = { selectionCompleted: true, ...request };
  return mockPreferences;
}

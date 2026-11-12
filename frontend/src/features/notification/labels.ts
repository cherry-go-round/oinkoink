// 알림 화면 문구. 시각·조건은 docs/notification-policy.md, 문장은 Figma 🧪 시안·검토 `1836:1856`을 따른다.

import type { NotificationPreferences, NotificationTopic } from './types';

/** 화면에 보이는 순서. */
export const NOTIFICATION_TOPICS: readonly NotificationTopic[] = [
  'applicationSchedule',
  'documentDeadline',
];

interface TopicLabel {
  title: string;
  /** MY 카드 요약·토스트에 쓰는 짧은 이름 */
  shortName: string;
  /** 동의 시트의 짧은 설명 */
  sheetDescription: string;
  /** 알림 설정 화면의 시각 설명 */
  settingsDescription: string;
  /** 끌 때 토스트 뒷문장 */
  offNote: string;
}

export const NOTIFICATION_TOPIC_LABELS: Record<NotificationTopic, TopicLabel> = {
  applicationSchedule: {
    title: '신청 일정 및 진행 상태 확인',
    shortName: '신청 일정',
    sheetDescription: '신청 시작일과 지난 일정 결과 확인',
    settingsDescription: '신청 시작일 오전 9시, 지난 일정 결과 확인은 다음 날 오후 1시',
    offNote: '일정이 다가와도 알려 드리지 않아요.',
  },
  documentDeadline: {
    title: '서류 기한',
    shortName: '서류 기한',
    sheetDescription: '서류 제출 마감 3일 전과 당일',
    settingsDescription: '서류 제출 마감 3일 전과 당일 오전 9시',
    offNote: '마감이 다가와도 알려 드리지 않아요.',
  },
};

export const NOTIFICATION_SCOPE_NOTE =
  '등록한 신청 기록의 확정 일정만 알려 드려요. 날짜가 아직 정해지지 않은 일정은 알리지 않아요.';

export const NOTIFICATION_SAVE_FAILED_MESSAGE =
  '알림 설정을 바꾸지 못했어요. 잠시 뒤 다시 시도해 주세요.';

/** 처음 켜면서 기기 권한까지 허용했을 때의 토스트(Figma 03-1 메모). */
export const NOTIFICATION_FIRST_ON_MESSAGE = '알림을 켰어요.';

/** 토글을 바꾼 뒤 토스트 문장. */
export function getNotificationToggleMessage(topic: NotificationTopic, isOn: boolean): string {
  const label = NOTIFICATION_TOPIC_LABELS[topic];
  return isOn
    ? `${label.shortName} 알림을 켰어요.`
    : `${label.shortName} 알림을 껐어요. ${label.offNote}`;
}

/** 내 정보 탭 「알림 설정」 아래 줄. 켜진 항목을 잇고, 모두 꺼졌거나 고르지 않았으면 「꺼짐」. */
export function getNotificationSummary(preferences: NotificationPreferences): string {
  if (!preferences.selectionCompleted) {
    return '꺼짐';
  }
  const names = NOTIFICATION_TOPICS.filter((topic) => preferences[topic]).map(
    (topic) => NOTIFICATION_TOPIC_LABELS[topic].shortName,
  );
  return names.length > 0 ? names.join(' · ') : '꺼짐';
}

/** 받은 알림 목록(-732, Figma 10 알림 「FUT-01 알림 목록 · 확정」). */
export const NOTIFICATION_LIST_TITLE = '알림';
export const NOTIFICATION_LIST_EMPTY_TITLE = '아직 받은 알림이 없어요';
export const NOTIFICATION_LIST_EMPTY_DESCRIPTION =
  '신청 일정과 서류 기한 알림이 오면\n여기에 모여요.';

// 알림 화면 문구. 시각·조건은 docs/notification-policy.md, 문장은 Figma 🧪 시안·검토 `1836:1856`을 따른다.
// 항목 이름·알림 설정 설명은 Figma 09 내 정보 확정(`2149:372`, -733)을 따른다.

import type { NotificationTopic } from './types';

/** 화면에 보이는 순서. */
export const NOTIFICATION_TOPICS: readonly NotificationTopic[] = [
  'applicationSchedule',
  'documentDeadline',
];

interface TopicLabel {
  title: string;
  /** 토스트에 쓰는 짧은 이름 */
  shortName: string;
  /** 동의 시트의 짧은 설명 */
  sheetDescription: string;
  /** 알림 설정 화면의 설명 */
  settingsDescription: string;
  /** 끌 때 토스트 뒷문장 */
  offNote: string;
}

export const NOTIFICATION_TOPIC_LABELS: Record<NotificationTopic, TopicLabel> = {
  applicationSchedule: {
    title: '신청 일정 알림',
    shortName: '신청 일정',
    sheetDescription: '신청 시작일과 지난 일정 결과 확인',
    settingsDescription: '신청 시작일과 지난 일정의 결과를 알려 드려요.',
    offNote: '일정이 다가와도 알려 드리지 않아요.',
  },
  documentDeadline: {
    title: '서류 마감 알림',
    shortName: '서류 마감',
    sheetDescription: '서류 제출 마감 3일 전과 당일',
    settingsDescription: '서류 제출 마감 전에 미리 알려 드려요.',
    offNote: '마감이 다가와도 알려 드리지 않아요.',
  },
};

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

/** 받은 알림 목록(-732, Figma 10 알림 「FUT-01 알림 목록 · 확정」). */
export const NOTIFICATION_LIST_TITLE = '알림';
export const NOTIFICATION_LIST_EMPTY_TITLE = '아직 받은 알림이 없어요';
export const NOTIFICATION_LIST_EMPTY_DESCRIPTION =
  '신청 일정과 서류 기한 알림이 오면\n여기에 모여요.';

import { getNotificationSummary, getNotificationToggleMessage } from './labels';
import type { NotificationPreferences } from './types';

function createPreferences(overrides: Partial<NotificationPreferences>): NotificationPreferences {
  return {
    selectionCompleted: true,
    applicationSchedule: false,
    documentDeadline: false,
    noticeChange: false,
    ...overrides,
  };
}

describe('getNotificationSummary', () => {
  it('고르지 않았으면 서버 값과 관계없이 꺼짐', () => {
    expect(
      getNotificationSummary(
        createPreferences({ selectionCompleted: false, applicationSchedule: true }),
      ),
    ).toBe('꺼짐');
  });

  it('모두 끄면 꺼짐', () => {
    expect(getNotificationSummary(createPreferences({}))).toBe('꺼짐');
  });

  it('켜진 항목만 화면 순서대로 잇는다', () => {
    expect(getNotificationSummary(createPreferences({ documentDeadline: true }))).toBe('서류 기한');
    expect(
      getNotificationSummary(
        createPreferences({ applicationSchedule: true, documentDeadline: true }),
      ),
    ).toBe('신청 일정 · 서류 기한');
  });

  it('공고 변경은 요약에 넣지 않는다', () => {
    expect(getNotificationSummary(createPreferences({ noticeChange: true }))).toBe('꺼짐');
  });
});

describe('getNotificationToggleMessage', () => {
  it('끌 때는 무엇을 못 받게 되는지 함께 알린다', () => {
    expect(getNotificationToggleMessage('documentDeadline', false)).toBe(
      '서류 기한 알림을 껐어요. 마감이 다가와도 알려 드리지 않아요.',
    );
    expect(getNotificationToggleMessage('applicationSchedule', false)).toBe(
      '신청 일정 알림을 껐어요. 일정이 다가와도 알려 드리지 않아요.',
    );
  });

  it('켤 때는 짧게 알린다', () => {
    expect(getNotificationToggleMessage('documentDeadline', true)).toBe('서류 기한 알림을 켰어요.');
  });
});

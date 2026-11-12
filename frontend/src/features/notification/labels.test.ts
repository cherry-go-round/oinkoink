import { getNotificationToggleMessage } from './labels';

describe('getNotificationToggleMessage', () => {
  it('끌 때는 무엇을 못 받게 되는지 함께 알린다', () => {
    expect(getNotificationToggleMessage('documentDeadline', false)).toBe(
      '서류 마감 알림을 껐어요. 마감이 다가와도 알려 드리지 않아요.',
    );
    expect(getNotificationToggleMessage('applicationSchedule', false)).toBe(
      '신청 일정 알림을 껐어요. 일정이 다가와도 알려 드리지 않아요.',
    );
  });

  it('켤 때는 짧게 알린다', () => {
    expect(getNotificationToggleMessage('documentDeadline', true)).toBe('서류 마감 알림을 켰어요.');
  });
});

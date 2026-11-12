import { toNotificationPermission } from './permissionStatus';

describe('toNotificationPermission', () => {
  it('허용', () => {
    expect(toNotificationPermission({ status: 'granted', canAskAgain: true })).toBe('granted');
  });

  it('다시 물을 수 없는 거절만 거절로 본다', () => {
    expect(toNotificationPermission({ status: 'denied', canAskAgain: false })).toBe('denied');
    expect(toNotificationPermission({ status: 'denied', canAskAgain: true })).toBe('undetermined');
  });

  it('아직 묻지 않음', () => {
    expect(toNotificationPermission({ status: 'undetermined', canAskAgain: true })).toBe(
      'undetermined',
    );
  });
});

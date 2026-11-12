import type * as NotificationsModule from 'expo-notifications';

import type * as EventsModule from './pushNotificationEvents';
import type * as RemotePushModule from './remotePush';

jest.mock('expo-notifications', () => ({
  addPushTokenListener: jest.fn(),
}));
jest.mock('./remotePush', () => ({ isRemotePushAvailable: jest.fn() }));

type TokenHandler = (token: { type: string; data: string }) => void;

/** 마지막으로 본 토큰은 모듈 안에 남으므로 테스트마다 새로 불러온다. */
function loadEvents(isAvailable = true) {
  jest.resetModules();
  const notifications = jest.requireMock<typeof NotificationsModule>('expo-notifications');
  const remotePush = jest.requireMock<typeof RemotePushModule>('./remotePush');
  jest.mocked(remotePush.isRemotePushAvailable).mockReturnValue(isAvailable);
  const remove = jest.fn();
  const handlers: TokenHandler[] = [];
  jest.mocked(notifications.addPushTokenListener).mockImplementation((handler) => {
    handlers.push(handler as unknown as TokenHandler);
    return { remove };
  });
  const events = jest.requireActual<typeof EventsModule>('./pushNotificationEvents');
  return { events, handlers, remove, notifications };
}

describe('addPushTokenChangeListener', () => {
  it('같은 토큰 이벤트가 이어져도 한 번만 부른다', () => {
    const { events, handlers } = loadEvents();
    const listener = jest.fn();
    events.addPushTokenChangeListener(listener);

    handlers[0]({ type: 'android', data: 'fcm-1' });
    handlers[0]({ type: 'android', data: 'fcm-1' });
    handlers[0]({ type: 'android', data: 'fcm-1' });

    expect(listener).toHaveBeenCalledTimes(1);
  });

  it('토큰이 바뀌면 다시 부른다', () => {
    const { events, handlers } = loadEvents();
    const listener = jest.fn();
    events.addPushTokenChangeListener(listener);

    handlers[0]({ type: 'android', data: 'fcm-1' });
    handlers[0]({ type: 'android', data: 'fcm-2' });

    expect(listener).toHaveBeenCalledTimes(2);
  });

  it('다시 붙여도 이미 본 토큰으로는 부르지 않는다', () => {
    const { events, handlers } = loadEvents();
    const first = jest.fn();
    events.addPushTokenChangeListener(first)();
    handlers[0]({ type: 'android', data: 'fcm-1' });

    const second = jest.fn();
    events.addPushTokenChangeListener(second);
    handlers[1]({ type: 'android', data: 'fcm-1' });

    expect(second).not.toHaveBeenCalled();
  });

  it('Android Expo Go에서는 붙이지 않는다', () => {
    const { events, notifications } = loadEvents(false);
    events.addPushTokenChangeListener(jest.fn());

    expect(notifications.addPushTokenListener).not.toHaveBeenCalled();
  });
});

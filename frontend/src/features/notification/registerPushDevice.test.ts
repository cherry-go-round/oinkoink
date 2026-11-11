import * as Device from 'expo-device';
import * as Notifications from 'expo-notifications';

import { getRefreshToken } from '@/api/authToken';

import { getInstallationId } from './installationId';
import { getNotificationPermission } from './notificationPermission';
import { replacePushDevice } from './pushDeviceApi';
import { registerPushDevice } from './registerPushDevice';

jest.mock('expo-constants', () => ({
  __esModule: true,
  default: { expoConfig: { extra: { eas: { projectId: 'project-1' } } } },
}));
jest.mock('expo-device', () => ({ isDevice: true }));
jest.mock('expo-notifications', () => ({
  AndroidImportance: { HIGH: 4 },
  setNotificationChannelAsync: jest.fn(),
  getExpoPushTokenAsync: jest.fn(),
}));
jest.mock('@/api/authToken', () => ({ getRefreshToken: jest.fn() }));
jest.mock('./installationId', () => ({ getInstallationId: jest.fn() }));
jest.mock('./notificationPermission', () => ({ getNotificationPermission: jest.fn() }));
jest.mock('./pushDeviceApi', () => ({ replacePushDevice: jest.fn() }));

const mockedDevice = Device as { isDevice: boolean };
const mockedGetExpoPushTokenAsync = jest.mocked(Notifications.getExpoPushTokenAsync);
const mockedGetRefreshToken = jest.mocked(getRefreshToken);
const mockedGetInstallationId = jest.mocked(getInstallationId);
const mockedGetNotificationPermission = jest.mocked(getNotificationPermission);
const mockedReplacePushDevice = jest.mocked(replacePushDevice);

describe('registerPushDevice', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockedDevice.isDevice = true;
    mockedGetNotificationPermission.mockResolvedValue('granted');
    mockedGetRefreshToken.mockResolvedValue('refresh-1');
    mockedGetInstallationId.mockResolvedValue('install-1');
    mockedGetExpoPushTokenAsync.mockResolvedValue({
      type: 'expo',
      data: 'ExponentPushToken[abc]',
    });
  });

  it('권한이 있으면 Expo 토큰을 설치 id로 등록한다', async () => {
    await expect(registerPushDevice()).resolves.toBe(true);

    expect(mockedGetExpoPushTokenAsync).toHaveBeenCalledWith({ projectId: 'project-1' });
    expect(mockedReplacePushDevice).toHaveBeenCalledWith('install-1', {
      pushToken: 'ExponentPushToken[abc]',
      platform: 'IOS',
      refreshToken: 'refresh-1',
    });
  });

  it('권한이 없으면 묻지 않고 등록하지 않는다', async () => {
    mockedGetNotificationPermission.mockResolvedValue('undetermined');

    await expect(registerPushDevice()).resolves.toBe(false);
    expect(mockedGetExpoPushTokenAsync).not.toHaveBeenCalled();
    expect(mockedReplacePushDevice).not.toHaveBeenCalled();
  });

  it('실기기가 아니면 등록하지 않는다', async () => {
    mockedDevice.isDevice = false;

    await expect(registerPushDevice()).resolves.toBe(false);
    expect(mockedReplacePushDevice).not.toHaveBeenCalled();
  });

  it('로그인 세션이 없으면 등록하지 않는다', async () => {
    mockedGetRefreshToken.mockResolvedValue(null);

    await expect(registerPushDevice()).resolves.toBe(false);
    expect(mockedReplacePushDevice).not.toHaveBeenCalled();
  });

  it('등록이 실패하면 던진다', async () => {
    mockedReplacePushDevice.mockRejectedValue(new Error('network'));

    await expect(registerPushDevice()).rejects.toThrow('network');
  });
});

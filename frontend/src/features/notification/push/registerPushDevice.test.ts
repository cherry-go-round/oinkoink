import Constants, { ExecutionEnvironment } from 'expo-constants';
import * as Device from 'expo-device';
import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';

import { getRefreshToken } from '@/api/authToken';

import { getInstallationId } from './installationId';
import { getNotificationPermission } from '../permission/notificationPermission';
import { replacePushDevice } from '../api';
import { registerPushDevice } from './registerPushDevice';

jest.mock('expo-constants', () => ({
  __esModule: true,
  ExecutionEnvironment: { Bare: 'bare', Standalone: 'standalone', StoreClient: 'storeClient' },
  default: {
    executionEnvironment: 'standalone',
    expoConfig: { extra: { eas: { projectId: 'project-1' }, firebaseConfigured: true } },
  },
}));
jest.mock('expo-device', () => ({ isDevice: true }));
jest.mock('expo-notifications', () => ({
  AndroidImportance: { HIGH: 4 },
  setNotificationChannelAsync: jest.fn(),
  getExpoPushTokenAsync: jest.fn(),
}));
jest.mock('@/api/authToken', () => ({ getRefreshToken: jest.fn() }));
jest.mock('./installationId', () => ({ getInstallationId: jest.fn() }));
jest.mock('../permission/notificationPermission', () => ({ getNotificationPermission: jest.fn() }));
jest.mock('../api', () => ({ replacePushDevice: jest.fn() }));

const mockedConstants = Constants as { executionEnvironment: string };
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

  // replaceProperty로 바꾼 Platform.OS·실행 환경을 되돌린다
  afterEach(() => {
    jest.restoreAllMocks();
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

  it('Android Expo Go면 토큰을 받지 않고 등록하지 않는다(-630)', async () => {
    jest.replaceProperty(Platform, 'OS', 'android');
    jest.replaceProperty(mockedConstants, 'executionEnvironment', ExecutionEnvironment.StoreClient);

    await expect(registerPushDevice()).resolves.toBe(false);
    expect(mockedGetExpoPushTokenAsync).not.toHaveBeenCalled();
    expect(mockedReplacePushDevice).not.toHaveBeenCalled();
  });

  it('Android 개발·스토어 빌드면 등록한다', async () => {
    jest.replaceProperty(Platform, 'OS', 'android');

    await expect(registerPushDevice()).resolves.toBe(true);
    expect(mockedReplacePushDevice).toHaveBeenCalledWith(
      'install-1',
      expect.objectContaining({ platform: 'ANDROID' }),
    );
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

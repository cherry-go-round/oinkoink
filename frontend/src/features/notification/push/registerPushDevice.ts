// 기기 알림 권한이 있으면 Expo 푸시 토큰을 받아 서버에 등록한다(FUT-01, -558).
// 권한은 여기서 묻지 않는다. 동의 시트·알림 설정 화면이 먼저 묻고 허용되면 부른다.
// 웹은 registerPushDevice.web.ts를 쓴다.

import Constants from 'expo-constants';
import * as Device from 'expo-device';
import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';

import { getRefreshToken } from '@/api/authToken';

import { getInstallationId } from './installationId';
import { getNotificationPermission } from '../permission/notificationPermission';
import { replacePushDevice } from '../api';
import { isRemotePushAvailable } from './remotePush';

/**
 * 서버가 Expo에 `channelId` 없이 보내므로 Expo 기본 채널 id(`default`)를 쓴다.
 * 이름은 기기 설정 → 앱 알림에 보인다.
 */
const ANDROID_CHANNEL_ID = 'default';
const ANDROID_CHANNEL_NAME = '일정 알림';

/**
 * 등록했으면 true. 실기기가 아니거나, Android Expo Go거나, 권한이 없거나, 로그인 세션이 없으면 보내지 않고 false.
 * 토큰 받기·등록이 실패하면 던진다. 부르는 쪽은 화면에 알리지 않고, 다음 앱 시작·로그인 때 다시 등록된다.
 */
export async function registerPushDevice(): Promise<boolean> {
  if (
    !Device.isDevice ||
    (Platform.OS !== 'android' && Platform.OS !== 'ios') ||
    !isRemotePushAvailable()
  ) {
    return false;
  }
  if ((await getNotificationPermission()) !== 'granted') {
    return false;
  }
  const refreshToken = await getRefreshToken();
  if (!refreshToken) {
    return false;
  }
  if (Platform.OS === 'android') {
    // 안드로이드 8 이상은 채널이 있어야 알림이 보인다. HIGH여야 화면 위 배너로 뜬다.
    await Notifications.setNotificationChannelAsync(ANDROID_CHANNEL_ID, {
      name: ANDROID_CHANNEL_NAME,
      importance: Notifications.AndroidImportance.HIGH,
    });
  }
  const projectId: string | undefined = Constants.expoConfig?.extra?.eas?.projectId;
  const { data: pushToken } = await Notifications.getExpoPushTokenAsync({ projectId });
  const installationId = await getInstallationId();
  await replacePushDevice(installationId, {
    pushToken,
    platform: Platform.OS === 'ios' ? 'IOS' : 'ANDROID',
    refreshToken,
  });
  return true;
}

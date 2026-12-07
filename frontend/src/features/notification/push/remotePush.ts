// 원격 푸시를 쓸 수 있는 실행 환경인지. 웹은 remotePush를 부르는 파일마다 .web.ts가 따로 있다.

import Constants, { ExecutionEnvironment } from 'expo-constants';
import { Platform } from 'react-native';

/**
 * Android Expo Go면 false. SDK 53부터 Android Expo Go에는 원격 푸시가 없어
 * 토큰 받기·토큰 바뀜 리스너가 오류를 던진다(리스너 오류는 로그인 직후 앱을 닫았다, -630).
 * Expo 프로젝트가 필요하며, Android에서는 Firebase가 설정된 빌드에서만 지원한다.
 */
export function isRemotePushAvailable(): boolean {
  const extra = Constants.expoConfig?.extra;
  return (
    !!extra?.eas?.projectId &&
    (Platform.OS !== 'android' ||
      (Constants.executionEnvironment !== ExecutionEnvironment.StoreClient &&
        extra.firebaseConfigured === true))
  );
}

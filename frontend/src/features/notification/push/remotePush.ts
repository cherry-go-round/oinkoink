// 원격 푸시를 쓸 수 있는 실행 환경인지. 웹은 remotePush를 부르는 파일마다 .web.ts가 따로 있다.

import Constants, { ExecutionEnvironment } from 'expo-constants';
import { Platform } from 'react-native';

/**
 * Android Expo Go면 false. SDK 53부터 Android Expo Go에는 원격 푸시가 없어
 * 토큰 받기·토큰 바뀜 리스너가 오류를 던진다(리스너 오류는 로그인 직후 앱을 닫았다, -630).
 * 개발 빌드·스토어 빌드와 iOS Expo Go는 true.
 */
export function isRemotePushAvailable(): boolean {
  return !(
    Platform.OS === 'android' && Constants.executionEnvironment === ExecutionEnvironment.StoreClient
  );
}

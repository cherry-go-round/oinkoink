import { useEffect } from 'react';

import { addPushTokenChangeListener } from '../push/pushNotificationEvents';
import { registerPushDevice } from '../push/registerPushDevice';

/**
 * 로그인 상태면 권한을 묻지 않고 기기 토큰을 등록한다. 이미 허용한 기기의 앱 시작·다시 로그인·재설치가 여기로 온다.
 * 토큰이 바뀌면 같은 설치 id로 다시 등록한다. 처음 허용할 때의 등록은 동의 시트·알림 설정이 한다.
 */
export function usePushRegistration(isSignedIn: boolean) {
  useEffect(() => {
    if (!isSignedIn) {
      return;
    }
    registerPushDeviceQuietly();
    return addPushTokenChangeListener(registerPushDeviceQuietly);
  }, [isSignedIn]);
}

/** 등록 실패는 화면에 알리지 않는다. 다음 앱 시작·로그인 때 다시 등록된다. */
export function registerPushDeviceQuietly(): void {
  registerPushDevice().catch(() => false);
}

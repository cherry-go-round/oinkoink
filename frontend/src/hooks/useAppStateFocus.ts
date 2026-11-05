import { focusManager } from '@tanstack/react-query';
import { useEffect } from 'react';
import { AppState, Platform, type AppStateStatus } from 'react-native';

/**
 * 앱이 배경에서 돌아오면 react-query에 화면 포커스로 알려, 보고 있는 화면의 요청을 다시 보내게 한다.
 * React Native에는 창 포커스가 없어서 AppState로 대신한다(react-query React Native 안내). 웹은 react-query가
 * 브라우저 포커스를 직접 본다. 루트 레이아웃에서 한 번만 건다.
 */
export function useAppStateFocus() {
  useEffect(() => {
    if (Platform.OS === 'web') {
      return;
    }
    const subscription = AppState.addEventListener('change', (status: AppStateStatus) => {
      focusManager.setFocused(status === 'active');
    });
    return () => subscription.remove();
  }, []);
}

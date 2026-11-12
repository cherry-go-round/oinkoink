import { useEffect, useState } from 'react';
import { Keyboard, Platform } from 'react-native';

/**
 * 화면 아래를 가리는 키보드 높이(없으면 0). 바닥에 붙은 바텀시트를 키보드 위로 올릴 때 쓴다.
 * 앱이 edge-to-edge라 안드로이드도 창이 줄지 않으므로 두 플랫폼 모두 이 값만큼 띄운다.
 * iOS는 키보드가 움직이기 시작할 때(`Will`), 안드로이드는 다 올라온 뒤(`Did`)에만 알림이 온다.
 */
export function useKeyboardHeight(): number {
  const [height, setHeight] = useState(0);

  useEffect(() => {
    const showEvent = Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow';
    const hideEvent = Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide';
    const showSubscription = Keyboard.addListener(showEvent, (event) =>
      setHeight(event.endCoordinates.height),
    );
    const hideSubscription = Keyboard.addListener(hideEvent, () => setHeight(0));
    return () => {
      showSubscription.remove();
      hideSubscription.remove();
    };
  }, []);

  return height;
}

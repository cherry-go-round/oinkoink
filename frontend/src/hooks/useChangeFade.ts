import { useEffect, useRef, useState } from 'react';
import { Animated } from 'react-native';

import { useReduceMotion } from './useReduceMotion';

/**
 * 글자가 바뀌면 0 → 1로 짧게 나타내는 투명도. 처음 그릴 때와 「동작 줄이기」면 움직이지 않는다.
 * 「제출했어요」 뒤 상자·배지·카드 글자가 바뀔 때 쓴다(Figma 08 진행 중 확정 주석 ④·⑤, -840).
 */
export function useChangeFade(key: string, duration: number): Animated.Value {
  const isReduceMotion = useReduceMotion();
  const [opacity] = useState(() => new Animated.Value(1));
  const previousKey = useRef(key);
  useEffect(() => {
    if (previousKey.current === key) {
      return;
    }
    previousKey.current = key;
    if (isReduceMotion) {
      opacity.setValue(1);
      return;
    }
    opacity.setValue(0);
    Animated.timing(opacity, { toValue: 1, duration, useNativeDriver: true }).start();
  }, [key, duration, isReduceMotion, opacity]);
  return opacity;
}

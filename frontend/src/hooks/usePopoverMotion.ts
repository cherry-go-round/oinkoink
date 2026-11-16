import { useEffect, useState } from 'react';
import { Animated, Easing } from 'react-native';

import { useReduceMotion } from '@/hooks/useReduceMotion';

/** Figma 08 세 탭 확정 주석 ②: 열 때 150ms ease-out(opacity 0 → 1, scale 0.96 → 1), 닫을 때 120ms 페이드 아웃. */
const OPEN_DURATION = 150;
const CLOSE_DURATION = 120;
const OPEN_SCALE = 0.96;

interface PopoverMotion {
  /** 팝오버 틀에 줄 opacity·scale */
  style: {
    opacity: Animated.Value;
    transform: { scale: Animated.Value }[];
  };
  /** 120ms 페이드 아웃이 끝난 뒤 action을 부른다. 닫히는 중에 또 누르면 무시한다. */
  closeThen: (action: () => void) => void;
}

/**
 * ⋮·진행 단계 수정 팝오버의 열고 닫는 움직임. 「동작 줄이기」면 크기 변화 없이 바로 열고 닫는다.
 * 팝오버가 처음 그려질 때 열리고, 닫기는 closeThen으로 감싼 동작이 끝낸다.
 */
export function usePopoverMotion(): PopoverMotion {
  const isReduceMotion = useReduceMotion();
  const [opacity] = useState(() => new Animated.Value(0));
  const [scale] = useState(() => new Animated.Value(OPEN_SCALE));
  const [isClosing, setIsClosing] = useState(false);

  useEffect(() => {
    const animation = Animated.parallel([
      Animated.timing(opacity, {
        toValue: 1,
        duration: OPEN_DURATION,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
      Animated.timing(scale, {
        toValue: 1,
        duration: OPEN_DURATION,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
    ]);
    animation.start();
    return () => animation.stop();
  }, [opacity, scale]);

  useEffect(() => {
    if (isReduceMotion) {
      scale.setValue(1);
    }
  }, [isReduceMotion, scale]);

  function closeThen(action: () => void) {
    if (isClosing) {
      return;
    }
    setIsClosing(true);
    if (isReduceMotion) {
      action();
      return;
    }
    Animated.timing(opacity, {
      toValue: 0,
      duration: CLOSE_DURATION,
      easing: Easing.in(Easing.cubic),
      useNativeDriver: true,
    }).start(() => action());
  }

  return { style: { opacity, transform: [{ scale }] }, closeThen };
}

import { useEffect, useState, type ReactNode } from 'react';
import { Animated, Easing } from 'react-native';

import { useReduceMotion } from '@/hooks/useReduceMotion';

/** Figma 08 세 탭 확정 주석 ③: 빠지는 카드는 먼저 160ms 페이드 아웃. */
const LEAVE_DURATION = 160;

interface LeavingViewProps {
  /** true가 되면 페이드 아웃을 시작한다 */
  isLeaving: boolean;
  /** 페이드 아웃이 끝났을 때. 목록은 여기서 카드를 빼고 높이를 접는다 */
  onLeft: () => void;
  children: ReactNode;
}

/** 목록에서 빠질 카드를 감싼다. 「동작 줄이기」면 바로 onLeft를 부른다. */
export function LeavingView({ isLeaving, onLeft, children }: LeavingViewProps) {
  const isReduceMotion = useReduceMotion();
  const [opacity] = useState(() => new Animated.Value(1));

  useEffect(() => {
    if (!isLeaving) {
      return;
    }
    if (isReduceMotion) {
      onLeft();
      return;
    }
    const animation = Animated.timing(opacity, {
      toValue: 0,
      duration: LEAVE_DURATION,
      easing: Easing.in(Easing.cubic),
      useNativeDriver: true,
    });
    animation.start(({ finished }) => {
      if (finished) {
        onLeft();
      }
    });
    return () => animation.stop();
    // onLeft는 화면이 그릴 때마다 새로 만들어도 한 번만 부른다.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isLeaving, isReduceMotion, opacity]);

  return <Animated.View style={{ opacity }}>{children}</Animated.View>;
}

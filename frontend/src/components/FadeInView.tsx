import { useEffect, useState, type ReactNode } from 'react';
import { Animated, Easing, type StyleProp, type ViewStyle } from 'react-native';

import { useReduceMotion } from '@/hooks/useReduceMotion';

/** Figma 모션 「들어옴 200ms」, 아래에서 떠오르는 거리 8 */
const ENTER_DURATION = 200;
const ENTER_LIFT = 8;

interface FadeInViewProps {
  children: ReactNode;
  /** 시작을 늦출 시간(ms). 카드를 차례로 띄울 때 쓴다 */
  delay?: number;
  /** 아래 8px에서 떠오르는지. false면 페이드만. 「동작 줄이기」면 항상 페이드만 */
  isLifted?: boolean;
  style?: StyleProp<ViewStyle>;
}

/** 처음 그려질 때 페이드인(+ 아래 8px → 0, 200ms). 공고 카드 등장·빈 화면·검색 0건·조회 실패 문구가 쓴다(-710). */
export function FadeInView({ children, delay = 0, isLifted = true, style }: FadeInViewProps) {
  const isReduceMotion = useReduceMotion();
  const [opacity] = useState(() => new Animated.Value(0));
  const [translateY] = useState(() => new Animated.Value(isLifted ? ENTER_LIFT : 0));

  useEffect(() => {
    const animation = Animated.parallel([
      Animated.timing(opacity, {
        toValue: 1,
        duration: ENTER_DURATION,
        delay,
        useNativeDriver: true,
      }),
      Animated.timing(translateY, {
        toValue: 0,
        duration: ENTER_DURATION,
        delay,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
    ]);
    animation.start();
    return () => animation.stop();
  }, [delay, opacity, translateY]);

  useEffect(() => {
    if (isReduceMotion) {
      translateY.setValue(0);
    }
  }, [isReduceMotion, translateY]);

  return (
    <Animated.View style={[style, { opacity, transform: [{ translateY }] }]}>
      {children}
    </Animated.View>
  );
}

import { useEffect, useState } from 'react';
import { Animated, Easing } from 'react-native';

/** 본문이 밀리는 거리·시간. Figma 08 「메모 · 기록 등록 움직임」 ①(홈 주 이동과 같은 값) */
const SLIDE_DISTANCE = 24;
const SLIDE_DURATION = 200;

interface ShownScreen {
  screenKey: string;
  order: number;
  /** 앞으로 가면 1(오른쪽에서), 뒤로 가면 -1(왼쪽에서). 첫 화면은 0이라 움직이지 않는다 */
  direction: 1 | -1 | 0;
}

/**
 * 화면이 바뀔 때 본문만 옆으로 밀리며 나타나게 한다. 기록 등록 단계(-842)·신청할 주택 고르기 시트(-841)가 쓴다.
 * `order`는 화면 순서이고
 * `screenKey`가 바뀔 때만 움직인다. 첫 화면과 「동작 줄이기」는 움직이지 않는다.
 */
export function useStepSlide(screenKey: string, order: number, isReduceMotion: boolean) {
  const [shown, setShown] = useState<ShownScreen>({ screenKey, order, direction: 0 });
  const [translateX] = useState(() => new Animated.Value(0));
  const [opacity] = useState(() => new Animated.Value(1));
  // 화면이 바뀌면 이전 순서와 비교해 방향을 정한다(React 문서의 「렌더 중 이전 값과 비교」 방식).
  if (shown.screenKey !== screenKey) {
    setShown({ screenKey, order, direction: order >= shown.order ? 1 : -1 });
  }

  useEffect(() => {
    if (shown.direction === 0 || isReduceMotion) {
      translateX.setValue(0);
      opacity.setValue(1);
      return;
    }
    translateX.setValue(SLIDE_DISTANCE * shown.direction);
    opacity.setValue(0);
    const animation = Animated.parallel([
      Animated.timing(translateX, {
        toValue: 0,
        duration: SLIDE_DURATION,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
      Animated.timing(opacity, { toValue: 1, duration: SLIDE_DURATION, useNativeDriver: true }),
    ]);
    animation.start();
    return () => animation.stop();
  }, [shown, isReduceMotion, translateX, opacity]);

  return { transform: [{ translateX }], opacity };
}

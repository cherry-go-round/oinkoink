import { useEffect, useState } from 'react';
import { Animated } from 'react-native';

/** 사라지기 + 나타나기를 합친 시간. Figma 모션 「바뀜 150ms」 */
const CROSSFADE_DURATION = 150;

/**
 * 글자가 바뀌면 사라졌다가 새 글자로 나타난다(합쳐서 150ms). 처음 채워질 때와 「동작 줄이기」면 바로 바뀐다.
 * 홈 지역 제목·공고 목록 건수가 같이 쓴다(-710에서 홈 `HomeHero`에서 옮김).
 * 정리할 때는 아직 끝나지 않은 사라지기만 멈춘다. RN `Animated.timing`의 `stop()`은 값 자체를 멈춰서, 끝난 사라지기를
 * 멈추면 새 글자로 바꾼 뒤 시작한 나타나기까지 멈추고 제목이 투명하게 남는다(-711).
 */
export function useCrossfadeText(text: string, isReduceMotion: boolean) {
  const [shownText, setShownText] = useState(text);
  const [opacity] = useState(() => new Animated.Value(1));
  if (shownText !== text && (shownText === '' || isReduceMotion)) {
    setShownText(text);
  }

  useEffect(() => {
    if (isReduceMotion) {
      opacity.setValue(1);
      return;
    }
    if (text === shownText) {
      return;
    }
    const half = CROSSFADE_DURATION / 2;
    let isFadeOutDone = false;
    const fadeOut = Animated.timing(opacity, { toValue: 0, duration: half, useNativeDriver: true });
    fadeOut.start(({ finished }) => {
      if (!finished) {
        return;
      }
      isFadeOutDone = true;
      setShownText(text);
      Animated.timing(opacity, { toValue: 1, duration: half, useNativeDriver: true }).start();
    });
    return () => {
      if (!isFadeOutDone) {
        fadeOut.stop();
      }
    };
  }, [isReduceMotion, opacity, shownText, text]);

  return { text: shownText, opacity };
}

import { useEffect, useState } from 'react';
import { AccessibilityInfo } from 'react-native';

/**
 * 기기의 「동작 줄이기」가 켜져 있는지. 확인 전에는 false다.
 * 켜져 있으면 이동·크기 변화 없이 결과를 바로 보이거나 페이드만 쓴다(Figma 「메모 · 홈 모션」).
 */
export function useReduceMotion(): boolean {
  const [isReduceMotion, setIsReduceMotion] = useState(false);

  useEffect(() => {
    let isCancelled = false;
    AccessibilityInfo.isReduceMotionEnabled()
      .catch(() => false)
      .then((isEnabled) => {
        if (!isCancelled) {
          setIsReduceMotion(isEnabled);
        }
      });
    const subscription = AccessibilityInfo.addEventListener(
      'reduceMotionChanged',
      setIsReduceMotion,
    );
    return () => {
      isCancelled = true;
      subscription.remove();
    };
  }, []);

  return isReduceMotion;
}

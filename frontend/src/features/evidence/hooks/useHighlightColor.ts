import { useSyncExternalStore } from 'react';

import { colors } from '@/theme/colors';

export type HighlightColorKey = 'yellow' | 'orange' | 'green';

const HIGHLIGHT_COLOR_VALUES: Record<HighlightColorKey, string> = {
  yellow: colors.highlightYellow,
  orange: colors.highlightOrange,
  green: colors.highlightGreen,
};

// 앱이 켜져 있는 동안만 기억한다(10/30 결정). 앱을 다시 켜면 노랑으로 돌아간다.
let currentColorKey: HighlightColorKey = 'yellow';
const listeners = new Set<() => void>();

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function getCurrentColorKey() {
  return currentColorKey;
}

function setHighlightColorKey(nextColorKey: HighlightColorKey) {
  currentColorKey = nextColorKey;
  listeners.forEach((listener) => listener());
}

export function getHighlightColorValue(colorKey: HighlightColorKey): string {
  return HIGHLIGHT_COLOR_VALUES[colorKey];
}

/** 고른 형광펜 색. 다른 근거·다른 문서를 열어도 유지된다. */
export function useHighlightColor() {
  const highlightColorKey = useSyncExternalStore(subscribe, getCurrentColorKey, getCurrentColorKey);
  return { highlightColorKey, setHighlightColorKey };
}

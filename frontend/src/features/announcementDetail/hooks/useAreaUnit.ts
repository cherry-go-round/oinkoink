import { useSyncExternalStore } from 'react';

import type { AreaUnit } from '../areaUnit';

// 앱이 켜져 있는 동안만 기억한다(-748). 다른 주택 상세에도 유지하고, 앱을 다시 켜면 ㎡로 돌아간다.
let currentUnit: AreaUnit = 'm2';
const listeners = new Set<() => void>();

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function getCurrentUnit() {
  return currentUnit;
}

function toggleAreaUnit() {
  currentUnit = currentUnit === 'm2' ? 'pyeong' : 'm2';
  listeners.forEach((listener) => listener());
}

/** 주택 상세 면적 단위(㎡ ↔ 평). 주택형 탭·평면도 크게 보기 제목이 같이 쓴다. */
export function useAreaUnit() {
  const areaUnit = useSyncExternalStore(subscribe, getCurrentUnit, getCurrentUnit);
  return { areaUnit, toggleAreaUnit };
}

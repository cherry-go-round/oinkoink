import { useState } from 'react';
import { LayoutAnimation, type LayoutAnimationConfig } from 'react-native';

import { useReduceMotion } from '@/hooks/useReduceMotion';

/** Figma 08 세 탭 확정 주석 ③: 페이드 아웃 뒤 높이가 220ms ease-in-out으로 접히며 아래 카드가 올라온다. */
const COLLAPSE: LayoutAnimationConfig = {
  duration: 220,
  update: { type: LayoutAnimation.Types.easeInEaseOut },
  delete: {
    type: LayoutAnimation.Types.easeInEaseOut,
    property: LayoutAnimation.Properties.opacity,
  },
};
/** 저장에 실패해 카드가 돌아올 때 150ms 페이드 인. */
const RETURN: LayoutAnimationConfig = {
  duration: 150,
  create: {
    type: LayoutAnimation.Types.easeInEaseOut,
    property: LayoutAnimation.Properties.opacity,
  },
  update: { type: LayoutAnimation.Types.easeInEaseOut },
};

interface LeavingItems {
  /** 페이드 아웃 중인지(LeavingView의 isLeaving) */
  isLeaving: (key: string) => boolean;
  /** 목록에서 뺐는지. 뺀 카드는 그리지 않는다 */
  isHidden: (key: string) => boolean;
  /** 카드를 빼기 시작한다. 페이드 아웃이 끝나면 save를 부른다 */
  leave: (key: string, save: () => void) => void;
  /** LeavingView의 onLeft */
  finishLeaving: (key: string) => void;
  /** 저장에 실패했을 때 카드를 되돌린다 */
  restore: (key: string) => void;
  /** 저장해 목록에서 실제로 빠진 뒤 기억을 지운다(같은 카드가 다시 생겨도 보이게) */
  forget: (key: string) => void;
}

/**
 * 목록에서 카드를 뺄 때의 순서: 카드 페이드 아웃(LeavingView) → 높이 접기 → 저장.
 * 저장하고 목록을 다시 받으면 카드가 실제로 없어지고, 실패하면 restore로 되돌린다.
 * 높이 접기(LayoutAnimation)는 네이티브에서만 움직이고 웹에서는 바로 빠진다. 「동작 줄이기」면 접기도 바로 한다.
 */
export function useLeavingItems(): LeavingItems {
  const isReduceMotion = useReduceMotion();
  const [saves, setSaves] = useState<ReadonlyMap<string, () => void>>(new Map());
  const [hiddenKeys, setHiddenKeys] = useState<ReadonlySet<string>>(new Set());

  function leave(key: string, save: () => void) {
    setSaves((current) => new Map(current).set(key, save));
  }

  function finishLeaving(key: string) {
    const save = saves.get(key);
    if (!isReduceMotion) {
      LayoutAnimation.configureNext(COLLAPSE);
    }
    setSaves((current) => {
      const next = new Map(current);
      next.delete(key);
      return next;
    });
    setHiddenKeys((current) => new Set(current).add(key));
    save?.();
  }

  function restore(key: string) {
    if (!isReduceMotion) {
      LayoutAnimation.configureNext(RETURN);
    }
    forget(key);
  }

  function forget(key: string) {
    setHiddenKeys((current) => {
      const next = new Set(current);
      next.delete(key);
      return next;
    });
  }

  return {
    isLeaving: (key) => saves.has(key),
    isHidden: (key) => hiddenKeys.has(key),
    leave,
    finishLeaving,
    restore,
    forget,
  };
}

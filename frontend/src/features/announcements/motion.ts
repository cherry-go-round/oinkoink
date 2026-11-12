// 공고 카드 등장 모션 계산(Figma 공고 목록 11/12 주석 ④ `2047:545`).

/** 차례로 떠오르는 첫 화면 카드 수 */
export const LIFTED_CARD_COUNT = 6;
/** 카드마다 늦추는 시간(ms) */
export const CARD_STAGGER = 40;

/**
 * 목록 `index`번째 카드의 등장 방식. 첫 화면 6장은 위부터 40ms 간격으로 아래 8px에서 떠오르고,
 * 그 뒤(더 불러온 카드 포함)는 늦추지 않고 페이드만 한다.
 */
export function getCardEntrance(index: number): { delay: number; isLifted: boolean } {
  if (index < LIFTED_CARD_COUNT) {
    return { delay: index * CARD_STAGGER, isLifted: true };
  }
  return { delay: 0, isLifted: false };
}

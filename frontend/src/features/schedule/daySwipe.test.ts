import { getSwipeDirection } from './daySwipe';

const STRIDE = 339;

describe('그날 카드 넘기기 방향', () => {
  test('카드 폭의 1/4 넘게 왼쪽으로 끌면 다음 날, 오른쪽이면 전날', () => {
    expect(getSwipeDirection(-90, 0, STRIDE)).toBe(1);
    expect(getSwipeDirection(90, 0, STRIDE)).toBe(-1);
  });

  test('짧게 끌면 제자리', () => {
    expect(getSwipeDirection(-40, -0.1, STRIDE)).toBe(0);
    expect(getSwipeDirection(40, 0.1, STRIDE)).toBe(0);
  });

  test('짧아도 빠르게 튕기면 넘긴다', () => {
    expect(getSwipeDirection(-30, -0.8, STRIDE)).toBe(1);
    expect(getSwipeDirection(30, 0.8, STRIDE)).toBe(-1);
  });
});

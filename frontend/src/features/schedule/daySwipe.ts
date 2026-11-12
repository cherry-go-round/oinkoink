// 그날 카드를 옆으로 밀었을 때 전날·다음 날로 넘길지 정한다(S15P31A303-670).

/** 카드 폭(한 칸 거리)의 이만큼 넘게 끌면 넘긴다. */
const DISTANCE_RATIO = 0.25;
/** 이보다 빠르게 튕기면(px/ms) 짧게 끌어도 넘긴다. */
const FLICK_VELOCITY = 0.5;

/**
 * 끈 거리·속도로 넘길 방향. 1: 다음 날(왼쪽으로 밂), -1: 전날(오른쪽으로 밂), 0: 제자리.
 * `stride`는 카드 한 칸 거리(카드 폭 + 사이 여백)다.
 */
export function getSwipeDirection(dx: number, vx: number, stride: number): -1 | 0 | 1 {
  if (dx <= -stride * DISTANCE_RATIO || vx <= -FLICK_VELOCITY) {
    return 1;
  }
  if (dx >= stride * DISTANCE_RATIO || vx >= FLICK_VELOCITY) {
    return -1;
  }
  return 0;
}

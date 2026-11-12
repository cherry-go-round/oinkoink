// 평면도 크게 보기(-745)의 확대·이동·쓸어 닫기 계산. 화면(FloorPlanViewer)은 이 값으로 움직인다.

export const MIN_ZOOM = 1;
export const MAX_ZOOM = 4;
/** 두 번 탭하면 이 배율로 확대한다(Figma 동작 주석 ⑪) */
export const DOUBLE_TAP_ZOOM = 2;
/** 쓸어 닫기: 화면 높이의 이 비율보다 많이 내리거나, 이 속도(px/s)보다 빠르게 튕기면 닫는다(⑩) */
export const DRAG_CLOSE_RATIO = 0.25;
export const DRAG_CLOSE_VELOCITY = 1000;

/** 배율을 1~4배 안으로 */
export function clampZoom(scale: number): number {
  return Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, scale));
}

/**
 * 확대한 그림을 옮길 수 있는 거리. 가운데를 기준으로 확대하므로 한쪽으로 (크기 × (배율 − 1)) ÷ 2까지다.
 * 원래 크기(1배)면 0이라 옮기지 않는다.
 */
export function clampPan(offset: number, scale: number, size: number): number {
  const limit = Math.max(0, (size * (scale - 1)) / 2);
  return Math.min(limit, Math.max(-limit, offset));
}

/** 두 번 탭: 확대 중이면 원래 크기로, 아니면 2배로 */
export function getDoubleTapZoom(scale: number): number {
  return scale > MIN_ZOOM ? MIN_ZOOM : DOUBLE_TAP_ZOOM;
}

/** 아래로 끈 뒤 손을 뗐을 때 닫을지 */
export function shouldCloseByDrag(distance: number, velocity: number, height: number): boolean {
  return distance > height * DRAG_CLOSE_RATIO || velocity > DRAG_CLOSE_VELOCITY;
}

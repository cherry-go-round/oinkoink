import { clampPan, clampZoom, getDoubleTapZoom, shouldCloseByDrag } from './floorPlanZoom';

describe('평면도 크게 보기 확대·이동', () => {
  it('배율은 1~4배 안이다', () => {
    expect(clampZoom(0.5)).toBe(1);
    expect(clampZoom(2.5)).toBe(2.5);
    expect(clampZoom(6)).toBe(4);
  });

  it('확대한 만큼만 옮길 수 있고, 원래 크기면 옮기지 않는다', () => {
    expect(clampPan(50, 1, 300)).toBe(0);
    expect(clampPan(200, 2, 300)).toBe(150);
    expect(clampPan(-200, 2, 300)).toBe(-150);
    expect(clampPan(40, 2, 300)).toBe(40);
  });

  it('두 번 탭하면 2배와 원래 크기를 오간다', () => {
    expect(getDoubleTapZoom(1)).toBe(2);
    expect(getDoubleTapZoom(2.5)).toBe(1);
  });
});

describe('평면도 크게 보기 쓸어 닫기', () => {
  it('화면 높이의 25%보다 많이 내리거나 빠르게 튕기면 닫는다', () => {
    expect(shouldCloseByDrag(250, 0, 800)).toBe(true);
    expect(shouldCloseByDrag(100, 1200, 800)).toBe(true);
    expect(shouldCloseByDrag(100, 300, 800)).toBe(false);
  });
});

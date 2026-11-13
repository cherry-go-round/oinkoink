import {
  clampTrackX,
  findNearestIndex,
  shouldPlayStepHaptic,
  SliderDragState,
} from './depositSlider';

describe('findNearestIndex', () => {
  it('금액이 가장 가까운 단계를 고른다', () => {
    const deposits = [10, 20, 30, 45];
    expect(findNearestIndex(deposits, 0)).toBe(0);
    expect(findNearestIndex(deposits, 24)).toBe(1);
    expect(findNearestIndex(deposits, 26)).toBe(2);
    expect(findNearestIndex(deposits, 100)).toBe(3);
  });
});

describe('clampTrackX', () => {
  it('막대 밖으로 나간 손가락은 끝에 붙인다', () => {
    expect(clampTrackX(-30, 300)).toBe(0);
    expect(clampTrackX(150, 300)).toBe(150);
    expect(clampTrackX(420, 300)).toBe(300);
  });
});

describe('shouldPlayStepHaptic (기본 2, 끝 0·6)', () => {
  const check = (from: number, to: number) => shouldPlayStepHaptic(from, to, 2, 6);

  it('같은 단계면 진동하지 않는다', () => {
    expect(check(3, 3)).toBe(false);
  });

  it('중간 단계를 지날 때는 진동하지 않는다', () => {
    expect(check(3, 4)).toBe(false);
    expect(check(4, 3)).toBe(false);
  });

  it('기본에 닿거나 기본을 건너뛰면 진동한다', () => {
    expect(check(3, 2)).toBe(true);
    expect(check(1, 2)).toBe(true);
    expect(check(1, 3)).toBe(true);
    expect(check(4, 1)).toBe(true);
  });

  it('기본에서 떠날 때는 진동하지 않는다', () => {
    expect(check(2, 3)).toBe(false);
    expect(check(2, 1)).toBe(false);
  });

  it('양 끝에 닿으면 진동한다', () => {
    expect(check(1, 0)).toBe(true);
    expect(check(5, 6)).toBe(true);
    expect(check(3, 6)).toBe(true);
  });
});

describe('SliderDragState', () => {
  it('끄기를 시작했을 때만 끝낼 때 true를 준다', () => {
    const drag = new SliderDragState(2);
    expect(drag.finish()).toBe(false);
    drag.start();
    expect(drag.isDragging()).toBe(true);
    expect(drag.finish()).toBe(true);
    expect(drag.isDragging()).toBe(false);
  });

  it('마지막으로 알린 단계를 기억한다', () => {
    const drag = new SliderDragState(2);
    expect(drag.currentIndex()).toBe(2);
    drag.setIndex(5);
    expect(drag.currentIndex()).toBe(5);
  });
});

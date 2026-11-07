import { findVisibleStep, getTabScrollX } from './sectionScroll';

const TOPS = { 1: 0, 2: 300, 3: 500 };

describe('지금 보이는 영역', () => {
  it('기준선을 지난 마지막 영역이다', () => {
    expect(findVisibleStep(TOPS, 320, false, 1)).toBe(2);
  });

  it('어떤 영역도 지나지 않았으면 첫 영역이다', () => {
    expect(findVisibleStep({ 1: 20, 2: 300 }, 10, false, 1)).toBe(1);
  });

  it('맨 아래면 마지막 영역이다', () => {
    expect(findVisibleStep(TOPS, 320, true, 1)).toBe(3);
  });

  it('영역을 재기 전이면 첫 단계다', () => {
    expect(findVisibleStep({}, 0, false, 1)).toBe(1);
  });
});

describe('탭 줄 위치', () => {
  it('탭이 가운데에 오게 민다', () => {
    expect(getTabScrollX(400, 80, 360)).toBe(260);
  });

  it('왼쪽 끝을 넘지 않는다', () => {
    expect(getTabScrollX(10, 80, 360)).toBe(0);
  });
});

import { getCardEntrance } from './motion';

describe('공고 카드 등장', () => {
  it('첫 화면 6장은 위부터 40ms 간격으로 떠오른다', () => {
    expect(getCardEntrance(0)).toEqual({ delay: 0, isLifted: true });
    expect(getCardEntrance(1)).toEqual({ delay: 40, isLifted: true });
    expect(getCardEntrance(5)).toEqual({ delay: 200, isLifted: true });
  });

  it('7장째부터(더 불러온 카드 포함)는 늦추지 않고 페이드만 한다', () => {
    expect(getCardEntrance(6)).toEqual({ delay: 0, isLifted: false });
    expect(getCardEntrance(20)).toEqual({ delay: 0, isLifted: false });
  });
});

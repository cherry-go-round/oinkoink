import { findVisibleSection, type SectionTops } from './sectionScroll';

const TOPS: SectionTops = { analysis: 500, houses: 1500, schedule: 2300, notice: 2900 };

describe('공고 상세 지금 보이는 영역', () => {
  test('맨 위에서는 첫 영역(내 분석)', () => {
    expect(findVisibleSection(TOPS, 100, false)).toBe('analysis');
  });

  test('기준선이 영역 시작에 닿으면 그 영역', () => {
    expect(findVisibleSection(TOPS, 1499, false)).toBe('analysis');
    expect(findVisibleSection(TOPS, 1500, false)).toBe('houses');
    expect(findVisibleSection(TOPS, 2600, false)).toBe('schedule');
  });

  test('맨 아래까지 내리면 마지막 영역이 짧아도 마지막 영역', () => {
    expect(findVisibleSection(TOPS, 2600, true)).toBe('notice');
  });

  test('아직 재지 않은 영역은 건너뛴다', () => {
    expect(findVisibleSection({ analysis: 500 }, 3000, false)).toBe('analysis');
    expect(findVisibleSection({}, 3000, true)).toBe('analysis');
  });
});

// 글자 색 대비가 기준 아래로 내려가지 않게 지킨다(-848).
// 시연에서 회색 글자가 안 보인 적이 있어, 색을 바꿀 때 기준이 깨지면 여기서 걸리게 한다.
// 기준은 WCAG 2.1 상대 휘도: 본문 4.5:1, 큰 글자·아이콘 3:1, AAA 7:1.

import { colors } from './colors';

/** sRGB 한 칸을 선형 값으로. */
function toLinear(channel: number): number {
  const c = channel / 255;
  return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
}

/** 상대 휘도(WCAG 2.1). */
function getLuminance(hex: string): number {
  const value = hex.replace('#', '');
  const [r, g, b] = [0, 2, 4].map((start) => parseInt(value.slice(start, start + 2), 16));
  return 0.2126 * toLinear(r) + 0.7152 * toLinear(g) + 0.0722 * toLinear(b);
}

/** 두 색의 대비. 1(같음)부터 21(검정과 흰색)까지. */
export function getContrastRatio(foreground: string, background: string): number {
  const a = getLuminance(foreground);
  const b = getLuminance(background);
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
}

/** 글자가 올라가는 바탕 세 가지. 이 중 가장 나쁜 쪽을 기준으로 본다. */
const TEXT_BACKGROUNDS = [colors.surface, colors.bgSubtle, colors.bgInfo];

function getWorstRatio(foreground: string): number {
  return Math.min(...TEXT_BACKGROUNDS.map((bg) => getContrastRatio(foreground, bg)));
}

describe('대비 계산', () => {
  test('검정과 흰색이 21, 같은 색이 1이다', () => {
    expect(getContrastRatio('#000000', '#FFFFFF')).toBeCloseTo(21, 1);
    expect(getContrastRatio('#5E6774', '#5E6774')).toBeCloseTo(1, 5);
  });
});

// `tabInactive`는 일부러 뺐다. 하단 탭 라벨은 아이콘과 한 덩어리로 보여야 해 기준 미달을 알고 두는 예외다(-848).
describe('글자 색 대비', () => {
  test.each([
    ['textAccent', colors.textAccent],
    ['textPrimary', colors.textPrimary],
    ['textSecondary', colors.textSecondary],
  ])('%s는 세 바탕 모두에서 AAA(7)를 넘는다', (_name, color) => {
    expect(getWorstRatio(color)).toBeGreaterThanOrEqual(7);
  });

  test('textMuted는 AA(4.5)를 넘는다. 비활성 탭 글자·입력칸 안내 글에 쓴다', () => {
    expect(getWorstRatio(colors.textMuted)).toBeGreaterThanOrEqual(4.5);
  });

  test('countAccent는 AA(4.5)를 넘는다', () => {
    expect(getWorstRatio(colors.countAccent)).toBeGreaterThanOrEqual(4.5);
  });

  test('textInverse는 남색 버튼 위에서 AAA(7)를 넘는다', () => {
    expect(getContrastRatio(colors.textInverse, colors.textAccent)).toBeGreaterThanOrEqual(7);
  });

  // 비활성 버튼 글자는 버튼 바탕 위에만 올라간다.
  test('textDisabled는 비활성 버튼 바탕 위에서 AA(4.5)를 넘는다', () => {
    expect(getContrastRatio(colors.textDisabled, colors.actionDisabled)).toBeGreaterThanOrEqual(
      4.5,
    );
  });

  // 아이콘은 글자보다 기준이 낮다(3:1). 글자에는 textMuted를 쓴다.
  test('iconInactive는 아이콘 기준(3)을 넘는다', () => {
    expect(getWorstRatio(colors.iconInactive)).toBeGreaterThanOrEqual(3);
  });
});

describe('회색 세 단계', () => {
  test('본문 → 보조 → 비활성 순으로 연해진다', () => {
    const steps = [colors.textPrimary, colors.textSecondary, colors.textMuted].map((color) =>
      getContrastRatio(color, colors.surface),
    );
    expect(steps[0]).toBeGreaterThan(steps[1]);
    expect(steps[1]).toBeGreaterThan(steps[2]);
  });

  test('단계 사이가 뭉개지지 않는다(대비 차이 1.5 이상)', () => {
    const [primary, secondary, muted] = [
      colors.textPrimary,
      colors.textSecondary,
      colors.textMuted,
    ].map((color) => getContrastRatio(color, colors.surface));
    expect(primary - secondary).toBeGreaterThanOrEqual(1.5);
    expect(secondary - muted).toBeGreaterThanOrEqual(1.5);
  });
});

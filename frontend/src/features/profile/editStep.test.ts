import { parseEditStep } from './editStep';

describe('parseEditStep', () => {
  it('영역 번호(1~8)는 숫자로 읽는다', () => {
    expect(parseEditStep('1')).toBe(1);
    expect(parseEditStep('8')).toBe(8);
  });

  it('없는 영역 번호는 null이다', () => {
    expect(parseEditStep('0')).toBeNull();
    expect(parseEditStep('9')).toBeNull();
    expect(parseEditStep('')).toBeNull();
  });

  it('숫자가 아닌 값은 null이다', () => {
    expect(parseEditStep('abc')).toBeNull();
    expect(parseEditStep('1a')).toBeNull();
  });
});

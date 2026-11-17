import { calculatePyeong, getHouseTypeAreaLabel, getPyeongText } from './areaUnit';

describe('calculatePyeong', () => {
  it('㎡를 3.3058로 나눠 반올림한다', () => {
    expect(calculatePyeong(26)).toBe(8);
    expect(calculatePyeong(36)).toBe(11);
    expect(calculatePyeong(44)).toBe(13);
    expect(calculatePyeong(84)).toBe(25);
  });
});

describe('getHouseTypeAreaLabel', () => {
  it('㎡ 단위면 앞 숫자를 소수 없는 ㎡로 바꾸고 뒤 글자는 둔다(-844)', () => {
    expect(getHouseTypeAreaLabel('074.8500', 'm2')).toBe('74㎡');
    expect(getHouseTypeAreaLabel('059.0000A', 'm2')).toBe('59㎡A');
    expect(getHouseTypeAreaLabel('26A', 'm2', 26.37)).toBe('26㎡A');
    expect(getHouseTypeAreaLabel('59.9A', 'm2')).toBe('59㎡A');
    expect(getHouseTypeAreaLabel('전용 84㎡', 'm2')).toBe('84㎡');
    expect(getHouseTypeAreaLabel('21A/A-1 (주거약자)', 'm2')).toBe('21㎡A/A-1 (주거약자)');
  });

  it('㎡ 단위에서도 앞 숫자가 없는 이름은 그대로다', () => {
    expect(getHouseTypeAreaLabel('공통', 'm2')).toBe('공통');
    expect(getHouseTypeAreaLabel('101동 203호', 'm2', 59)).toBe('101동 203호');
  });

  it('평 단위면 앞 숫자를 평으로 바꾸고 뒤 글자는 둔다', () => {
    expect(getHouseTypeAreaLabel('26A', 'pyeong')).toBe('8평A');
    expect(getHouseTypeAreaLabel('36A', 'pyeong')).toBe('11평A');
    expect(getHouseTypeAreaLabel('44B', 'pyeong')).toBe('13평B');
    expect(getHouseTypeAreaLabel('36', 'pyeong')).toBe('11평');
    expect(getHouseTypeAreaLabel('59.9A', 'pyeong')).toBe('18평A');
    expect(getHouseTypeAreaLabel('21A/A-1 (주거약자)', 'pyeong')).toBe('6평A/A-1 (주거약자)');
  });

  it('평 단위도 소수 없는 정수다(-844)', () => {
    expect(getHouseTypeAreaLabel('074.8500', 'pyeong')).toBe('23평');
    expect(getHouseTypeAreaLabel('084.9800A', 'pyeong', 84.98)).toBe('26평A');
  });

  it('㎡ 글자가 붙은 이름은 ㎡까지 바꾼다', () => {
    expect(getHouseTypeAreaLabel('전용 84㎡', 'pyeong')).toBe('25평');
  });

  it('전용면적이 있으면 이름 숫자보다 먼저 쓴다', () => {
    expect(getHouseTypeAreaLabel('16A', 'pyeong', 14.5)).toBe('4평A');
  });

  it('앞 숫자가 없는 이름은 그대로다', () => {
    expect(getHouseTypeAreaLabel('공통', 'pyeong')).toBe('공통');
    expect(getHouseTypeAreaLabel('101동 203호', 'pyeong', 59)).toBe('101동 203호');
  });
});

describe('getPyeongText', () => {
  it('이름 앞 숫자나 전용면적으로 평 글자를 만든다', () => {
    expect(getPyeongText('26A')).toBe('8평');
    expect(getPyeongText('26A', 29.5)).toBe('9평');
  });

  it('셀 숫자가 없으면 null', () => {
    expect(getPyeongText('공통')).toBeNull();
  });
});

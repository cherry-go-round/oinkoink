import { formatDateInput, getFullAge, parseDateInput } from './dateInput';

describe('날짜 입력', () => {
  test('숫자만 받아 점을 찍고 실제 있는 날짜만 받는다', () => {
    expect(formatDateInput('19980315')).toBe('1998.03.15');
    expect(formatDateInput('1998.0')).toBe('1998.0');
    expect(parseDateInput('1998.03.15')).toBe('1998-03-15');
    expect(parseDateInput('2023.02.30')).toBeNull();
    expect(parseDateInput('1998.03')).toBeNull();
  });

  test('만 나이는 생일이 지나야 한 살 오른다', () => {
    expect(getFullAge('2020-03-12', '2026-03-11')).toBe(5);
    expect(getFullAge('2020-03-12', '2026-03-12')).toBe(6);
  });
});

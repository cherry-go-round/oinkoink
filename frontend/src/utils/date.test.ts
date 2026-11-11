import { formatMonthDayShortWeekday, formatWeekRange } from './date';

describe('날짜 글자', () => {
  test('홈 고른 날 머리는 「M월 D일 (요일)」', () => {
    expect(formatMonthDayShortWeekday('2026-10-30')).toBe('10월 30일 (금)');
    expect(formatMonthDayShortWeekday('2026-11-01')).toBe('11월 1일 (일)');
  });

  test('주 범위는 달이 바뀌면 끝에도 달을 붙인다', () => {
    expect(formatWeekRange('2026-10-25')).toBe('10월 25일 – 31일');
    expect(formatWeekRange('2026-11-29')).toBe('11월 29일 – 12월 5일');
  });
});

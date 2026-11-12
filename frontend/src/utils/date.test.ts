import {
  formatDotDate,
  formatMonthDayShortWeekday,
  formatWeekRange,
  getAsOfDate,
  getTodayDateKey,
} from './date';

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

describe('오늘·기준 날짜', () => {
  test('오늘은 기기 시간대의 연·월·일이다', () => {
    expect(getTodayDateKey(new Date(2026, 10, 2, 23, 59))).toBe('2026-11-02');
    expect(getTodayDateKey(new Date(2026, 0, 31, 0, 0))).toBe('2026-01-31');
  });

  test('서버 기준 시각은 KST 날짜만 남긴다', () => {
    expect(getAsOfDate('2026-10-28T23:30:00+09:00')).toBe('2026-10-28');
  });

  test('날짜에 점을 찍는다', () => {
    expect(formatDotDate('2026-10-16')).toBe('2026.10.16');
  });
});

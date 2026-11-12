// 날짜 입력 칸의 표기와 검사. 화면에는 'YYYY.MM.DD', 저장은 'YYYY-MM-DD'(DateKey)로 다룬다.

import type { DateKey } from '@/utils/date';

const DATE_DIGIT_COUNT = 8;

/** 사용자가 친 글자에서 숫자만 남겨 'YYYY.MM.DD' 모양으로 점을 찍는다. */
export function formatDateInput(text: string): string {
  const digits = text.replace(/\D/g, '').slice(0, DATE_DIGIT_COUNT);
  const parts = [digits.slice(0, 4), digits.slice(4, 6), digits.slice(6, 8)];
  return parts.filter((part) => part !== '').join('.');
}

/** 'YYYY.MM.DD'가 실제 있는 날짜면 DateKey, 아니면 null. */
export function parseDateInput(text: string): DateKey | null {
  const match = /^(\d{4})\.(\d{2})\.(\d{2})$/.exec(text);
  if (match === null) {
    return null;
  }
  const [year, month, day] = match.slice(1).map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  const isRealDate =
    date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
  return isRealDate && year >= 1900 ? `${match[1]}-${match[2]}-${match[3]}` : null;
}

/** DateKey → 'YYYY.MM.DD' */
export function formatDotDate(dateKey: DateKey): string {
  return dateKey.replace(/-/g, '.');
}

/** 기기 시간대 기준 오늘. 온보딩 값 검사(미래 날짜·태아)에만 쓴다. */
export function getTodayDateKey(now: Date = new Date()): DateKey {
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${now.getFullYear()}-${month}-${day}`;
}

/** 오늘 이후 날짜면 태아(출산 예정일)로 본다. */
export function isFutureDate(dateKey: DateKey, today: DateKey): boolean {
  return dateKey > today;
}

/** 만 나이. */
export function getFullAge(birthDate: DateKey, today: DateKey): number {
  const [birthYear, birthMonthDay] = [Number(birthDate.slice(0, 4)), birthDate.slice(5)];
  const [todayYear, todayMonthDay] = [Number(today.slice(0, 4)), today.slice(5)];
  return todayYear - birthYear - (todayMonthDay < birthMonthDay ? 1 : 0);
}

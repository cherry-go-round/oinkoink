// 'YYYY-MM-DD' 날짜 문자열 계산. 시간대 영향을 받지 않도록 UTC 자정 기준으로만 다룬다.

const DAY_MS = 24 * 60 * 60 * 1000;
export const WEEKDAY_LABELS = ['일', '월', '화', '수', '목', '금', '토'] as const;

export type DateKey = string;

function parseDateKey(dateKey: DateKey): Date {
  const [year, month, day] = dateKey.split('-').map(Number);
  return new Date(Date.UTC(year, month - 1, day));
}

function formatDateKey(date: Date): DateKey {
  return date.toISOString().slice(0, 10);
}

/** 날짜를 days일만큼 앞뒤로 옮긴다. 음수면 과거. */
export function shiftDate(dateKey: DateKey, days: number): DateKey {
  return formatDateKey(new Date(parseDateKey(dateKey).getTime() + days * DAY_MS));
}

/** 그 날짜가 속한 주의 일요일. */
export function getWeekStart(dateKey: DateKey): DateKey {
  return shiftDate(dateKey, -parseDateKey(dateKey).getUTCDay());
}

/** 일요일부터 토요일까지 7일. */
export function listWeekDates(weekStart: DateKey): DateKey[] {
  return Array.from({ length: 7 }, (_, index) => shiftDate(weekStart, index));
}

export function getDayOfMonth(dateKey: DateKey): number {
  return parseDateKey(dateKey).getUTCDate();
}

/** 0(일)~6(토) */
export function getWeekday(dateKey: DateKey): number {
  return parseDateKey(dateKey).getUTCDay();
}

/** 그 날짜가 속한 달의 1일. */
export function getMonthStart(dateKey: DateKey): DateKey {
  return `${dateKey.slice(0, 7)}-01`;
}

/** 그 날짜가 속한 달의 마지막 날. */
export function getMonthEnd(dateKey: DateKey): DateKey {
  const date = parseDateKey(dateKey);
  return formatDateKey(new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, 0)));
}

/** 달을 months만큼 앞뒤로 옮긴 달의 1일. 음수면 과거. */
export function shiftMonth(dateKey: DateKey, months: number): DateKey {
  const date = parseDateKey(dateKey);
  return formatDateKey(new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + months, 1)));
}

/** 예: '2026년 11월' */
export function formatYearMonth(dateKey: DateKey): string {
  const date = parseDateKey(dateKey);
  return `${date.getUTCFullYear()}년 ${date.getUTCMonth() + 1}월`;
}

/** `to`가 `from`보다 며칠 뒤인지. 지난 날짜면 음수. */
export function getDayDiff(from: DateKey, to: DateKey): number {
  return Math.round((parseDateKey(to).getTime() - parseDateKey(from).getTime()) / DAY_MS);
}

/** 예: '10월 30일 금요일' */
export function formatMonthDayWeekday(dateKey: DateKey): string {
  const date = parseDateKey(dateKey);
  return `${date.getUTCMonth() + 1}월 ${date.getUTCDate()}일 ${WEEKDAY_LABELS[date.getUTCDay()]}요일`;
}

/** 예: '10월 30일 (금)'. 홈 공고 일정의 고른 날 머리(Figma 홈 확정 `1987:1940`) */
export function formatMonthDayShortWeekday(dateKey: DateKey): string {
  const date = parseDateKey(dateKey);
  return `${date.getUTCMonth() + 1}월 ${date.getUTCDate()}일 (${WEEKDAY_LABELS[date.getUTCDay()]})`;
}

/** MM.DD. 예: '10.30', '09.05' */
export function formatMonthDotDay(dateKey: DateKey): string {
  return dateKey.slice(5).replace('-', '.');
}

/** MM.DD (요일). 예: '10.30 (금)' */
export function formatMonthDotDayWeekday(dateKey: DateKey): string {
  return `${formatMonthDotDay(dateKey)} (${WEEKDAY_LABELS[parseDateKey(dateKey).getUTCDay()]})`;
}

/** 예: '10월 25일 – 31일', 달이 바뀌면 '10월 29일 – 11월 4일' */
export function formatWeekRange(weekStart: DateKey): string {
  const start = parseDateKey(weekStart);
  const end = parseDateKey(shiftDate(weekStart, 6));
  const startLabel = `${start.getUTCMonth() + 1}월 ${start.getUTCDate()}일`;
  const endLabel =
    start.getUTCMonth() === end.getUTCMonth()
      ? `${end.getUTCDate()}일`
      : `${end.getUTCMonth() + 1}월 ${end.getUTCDate()}일`;
  return `${startLabel} – ${endLabel}`;
}

/**
 * 기기 시간대 기준 오늘. 입력 값 검사(미래 날짜·태아)와, 서버 기준 시각(asOf)이 없을 때 화면의 첫 날짜에 쓴다.
 * 테스트에서는 `now`를 넘겨 기기 시계를 쓰지 않는다.
 */
export function getTodayDateKey(now: Date = new Date()): DateKey {
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${now.getFullYear()}-${month}-${day}`;
}

/** '2026-10-16' → '2026.10.16' */
export function formatDotDate(dateKey: DateKey): string {
  return dateKey.replace(/-/g, '.');
}

/** 서버 기준 시각 → 그날. 예: '2026-10-28T09:30:00+09:00' → '2026-10-28'. 서버가 KST로 주므로 앞 10자리가 그날이다. */
export function getAsOfDate(asOf: string): DateKey {
  return asOf.slice(0, 10);
}

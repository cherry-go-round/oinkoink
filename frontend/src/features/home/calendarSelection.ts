// 홈 공고 일정 달력의 고른 날짜(S15P31A303-478). 고른 날짜는 날짜를 눌렀을 때만 바뀌고 주를 넘겨도 유지한다.
// 일정은 기간 단위라(-669) 「그날 일정」은 그날에 걸친 기간이다.

import type { ScheduleItem } from '@/features/schedule/types';
import { shiftDate, type DateKey } from '@/utils/date';

/** 고른 날짜와 고를 때 받은 그날 일정. 다시 불러온 일정 범위에 그 날짜가 빠져도 이 일정을 보여 준다. */
export interface CalendarSelection {
  date: DateKey;
  items: ScheduleItem[];
}

/** 그날에 걸친 일정. */
export function filterDayItems(items: ScheduleItem[], date: DateKey): ScheduleItem[] {
  return items.filter((item) => item.start <= date && item.end >= date);
}

/** 주 안에서 `from` 이후 일정이 걸친 첫 날짜. 없으면 null. */
export function findFirstScheduleDate(
  items: ScheduleItem[],
  weekStart: DateKey,
  from: DateKey,
): DateKey | null {
  const weekEnd = shiftDate(weekStart, 6);
  const dates = items
    .map((item) => (item.start > from ? item.start : from))
    .filter((date, index) => date <= weekEnd && date <= items[index].end)
    .sort();
  return dates[0] ?? null;
}

/** 한 날짜를 고른 상태. 지금 받은 일정 중 그날 일정을 함께 기억한다. */
export function createCalendarSelection(date: DateKey, items: ScheduleItem[]): CalendarSelection {
  return { date, items: filterDayItems(items, date) };
}

/**
 * 아래 칸에 보여 줄 날짜와 일정. 고른 날짜가 없으면 `autoDate`(이번 주 첫 일정 날짜)를 쓴다.
 * 받은 일정에 그 날짜가 있으면 받은 일정을, 없으면(불러온 범위 밖) 고를 때 기억한 일정을 쓴다.
 */
export function getSelectedSchedule(
  selection: CalendarSelection | null,
  items: ScheduleItem[],
  autoDate: DateKey | null,
): CalendarSelection | null {
  const date = selection?.date ?? autoDate;
  if (date === null) {
    return null;
  }
  const currentItems = filterDayItems(items, date);
  if (currentItems.length > 0 || selection === null) {
    return { date, items: currentItems };
  }
  return selection;
}

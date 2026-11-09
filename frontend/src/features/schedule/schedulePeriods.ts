// A21 점 일정을 달력 기간으로 묶고, 주마다 막대 조각과 줄을 정한다(S15P31A303-216).

import { getScheduleEventCodeName } from '@/features/announcementDetail/labels';
import type { HomeScheduleResponse } from '@/features/home/types';
import {
  formatMonthDotDayWeekday,
  getDayDiff,
  getMonthEnd,
  getWeekStart,
  shiftDate,
  type DateKey,
} from '@/utils/date';

import type { ScheduleItem, WeekSegment } from './types';

type ScheduleEventResponse = HomeScheduleResponse['events'][number];

// 같은 날의 시작점이 끝점보다 먼저 와야 하루 안에 끝나는 기간도 한 쌍으로 묶인다.
const POINT_ORDER = { START: 0, SINGLE: 1, END: 2 } as const;

function getPointOrder(event: ScheduleEventResponse): number {
  return POINT_ORDER[event.point ?? 'SINGLE'];
}

// 달력 칸(약 49px)에 들어가도록 줄인 이름. 나머지는 공고 상세와 같은 이름을 쓴다.
const CALENDAR_EVENT_NAMES: Record<string, string> = {
  WINNER_ANNOUNCE: '당첨 발표',
};

function getCalendarEventName(event: ScheduleEventResponse): string {
  return (
    CALENDAR_EVENT_NAMES[event.event] ?? getScheduleEventCodeName(event.event, event.sourceLabel)
  );
}

/**
 * A21 점 일정 → 달력 일정. 같은 공고·같은 `event`의 시작·끝을 한 기간으로 묶는다.
 * 끝점 하나만 받았으면(다른 달에 있음) 비는 쪽을 그달 첫날·마지막 날로 둔다.
 * 시작·끝이 둘 다 그달 밖인 기간은 A21이 주지 않아 그릴 수 없다(-324에서 BE와 정한다).
 */
export function toScheduleItems(
  events: ScheduleEventResponse[],
  monthStart: DateKey,
): ScheduleItem[] {
  const monthEnd = getMonthEnd(monthStart);
  const items: ScheduleItem[] = [];
  const openPeriods = new Map<string, ScheduleItem>();
  const sorted = [...events].sort(
    (a, b) => a.date.localeCompare(b.date) || getPointOrder(a) - getPointOrder(b),
  );

  for (const event of sorted) {
    const base = {
      kind: event.isMyApplication ? ('mine' as const) : ('interest' as const),
      noticeId: event.noticeId,
      noticeTitle: event.noticeTitle,
      event: event.event,
      eventName: getCalendarEventName(event),
    };
    const periodKey = `${event.noticeId}:${event.event}`;

    if (event.point === null) {
      items.push({
        ...base,
        id: event.eventId,
        start: event.date,
        end: event.date,
        startTime: event.time,
        endTime: event.time,
        hasStart: true,
        hasEnd: true,
        isSingleDay: true,
      });
    } else if (event.point === 'START') {
      const item: ScheduleItem = {
        ...base,
        id: event.eventId,
        start: event.date,
        end: monthEnd,
        startTime: event.time,
        endTime: null,
        hasStart: true,
        hasEnd: false,
        isSingleDay: false,
      };
      items.push(item);
      openPeriods.set(periodKey, item);
    } else {
      const open = openPeriods.get(periodKey);
      if (open) {
        open.end = event.date;
        open.endTime = event.time;
        open.hasEnd = true;
        openPeriods.delete(periodKey);
      } else {
        items.push({
          ...base,
          id: event.eventId,
          start: monthStart,
          end: event.date,
          startTime: null,
          endTime: event.time,
          hasStart: false,
          hasEnd: true,
          isSingleDay: false,
        });
      }
    }
  }
  return sortScheduleItems(items);
}

/** 내 신청 일정 먼저, 그 안에서는 일찍 시작하는 순, 같으면 긴 기간 먼저. */
function sortScheduleItems(items: ScheduleItem[]): ScheduleItem[] {
  return [...items].sort(
    (a, b) =>
      Number(a.kind === 'interest') - Number(b.kind === 'interest') ||
      a.start.localeCompare(b.start) ||
      b.end.localeCompare(a.end) ||
      a.id.localeCompare(b.id),
  );
}

/** 달력에 그릴 주의 일요일들. 1일이 든 주부터 마지막 날이 든 주까지. */
export function listMonthWeekStarts(monthStart: DateKey): DateKey[] {
  const monthEnd = getMonthEnd(monthStart);
  const weekStarts: DateKey[] = [];
  for (let weekStart = getWeekStart(monthStart); weekStart <= monthEnd;) {
    weekStarts.push(weekStart);
    weekStart = shiftDate(weekStart, 7);
  }
  return weekStarts;
}

/** 줄 하나에서 칸이 비었는지. */
function isLaneFree(lane: boolean[], startColumn: number, endColumn: number): boolean {
  return lane.slice(startColumn, endColumn + 1).every((isUsed) => !isUsed);
}

/**
 * 한 주의 막대 조각. 겹치면 아래 줄로 내린다.
 * 내 신청 일정이 위 줄들을 쓰고, 관심 지역 공고 접수는 그 아래 줄부터 쓴다(Figma: 파랑 위·회색 아래).
 */
export function listWeekSegments(items: ScheduleItem[], weekStart: DateKey): WeekSegment[] {
  const weekEnd = shiftDate(weekStart, 6);
  const lanes: boolean[][] = [];
  const segments: WeekSegment[] = [];
  let interestFirstLane: number | null = null;

  for (const item of sortScheduleItems(items)) {
    if (item.end < weekStart || item.start > weekEnd) {
      continue;
    }
    if (item.kind === 'interest' && interestFirstLane === null) {
      interestFirstLane = lanes.length;
    }
    const startColumn = getDayDiff(weekStart, item.start < weekStart ? weekStart : item.start);
    const endColumn = getDayDiff(weekStart, item.end > weekEnd ? weekEnd : item.end);
    let lane = item.kind === 'interest' ? (interestFirstLane ?? 0) : 0;
    while (lanes[lane] && !isLaneFree(lanes[lane], startColumn, endColumn)) {
      lane += 1;
    }
    lanes[lane] ??= Array<boolean>(7).fill(false);
    lanes[lane].fill(true, startColumn, endColumn + 1);
    segments.push({
      item,
      startColumn,
      endColumn,
      lane,
      isStart: item.hasStart && item.start >= weekStart,
      isEnd: item.hasEnd && item.end <= weekEnd,
    });
  }
  return segments;
}

/** 그날 걸친 일정. 순서는 달력과 같다. */
export function filterDayScheduleItems(items: ScheduleItem[], date: DateKey): ScheduleItem[] {
  return sortScheduleItems(items.filter((item) => item.start <= date && item.end >= date));
}

/**
 * 막대·목록 제목. 내 신청 일정: '행복주택 A · 서류 제출', 관심 지역 공고 접수: '경기 국민임대 접수'.
 */
export function getScheduleTitle(item: ScheduleItem): string {
  return item.kind === 'mine'
    ? `${item.noticeTitle} · ${item.eventName}`
    : `${item.noticeTitle} ${item.eventName}`;
}

function formatPoint(date: DateKey, time: string | null): string {
  const label = formatMonthDotDayWeekday(date);
  return time ? `${label} ${time}` : label;
}

/** 오늘과의 관계. 시작·끝을 받지 못한 쪽은 따지지 않는다. */
function getTodayNote(item: ScheduleItem, today: DateKey): string | null {
  const isStartToday = item.hasStart && item.start === today;
  const isEndToday = item.hasEnd && item.end === today;
  if (item.isSingleDay || (isStartToday && isEndToday)) {
    return isStartToday ? '오늘' : null;
  }
  if (isStartToday) {
    return '오늘 시작';
  }
  return isEndToday ? '오늘 마감' : null;
}

/**
 * 날짜 목록의 기간 줄. 예: '11.12 (목) 09:00 ~ 11.16 (월) · 오늘 시작'.
 * 다른 달에 있어 받지 못한 끝은 비운다: '~ 11.16 (월)', '11.25 (수) ~'.
 */
export function getScheduleDateText(item: ScheduleItem, today: DateKey): string {
  const range = item.isSingleDay
    ? formatPoint(item.start, item.startTime)
    : [
        item.hasStart ? formatPoint(item.start, item.startTime) : '',
        '~',
        item.hasEnd ? formatPoint(item.end, item.endTime) : '',
      ]
        .filter(Boolean)
        .join(' ');
  const note = getTodayNote(item, today);
  return note ? `${range} · ${note}` : range;
}

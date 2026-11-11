// 점 일정(-254·A21)을 달력 기간으로 묶고, 주마다 막대 조각과 줄을 정한다(S15P31A303-216).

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

import type { ScheduleItem, SchedulePointValue, WeekSegment } from './types';

/** 달력에 넣는 점 일정. A21 모양에, -254가 주는 신청 기록 id를 더했다(A21 일정은 없음). */
export type ScheduleEventResponse = HomeScheduleResponse['events'][number] & {
  applicationId?: string | null;
};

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

/** 같은 기간의 두 점이 공유하는 키. eventId의 마지막 `:` 앞부분이다(`…:{일정 항목}:START|END`). */
function getPeriodKey(eventId: string): string {
  const index = eventId.lastIndexOf(':');
  return index === -1 ? eventId : eventId.slice(0, index);
}

/**
 * 점 일정 → 달력 일정. 같은 일정 항목의 시작·끝을 한 기간으로 묶는다.
 * 점이 보는 달 밖이면(-254·A21 `includeOverlapping`은 겹치는 기간의 범위 밖 점도 준다) 그쪽을
 * 달의 첫날·마지막 날로 자르고 `has…`를 false로 둔다. 끝점 하나만 받았을 때도 같다.
 */
export function toScheduleItems(
  events: ScheduleEventResponse[],
  monthStart: DateKey,
): ScheduleItem[] {
  return toScheduleItemsInRange(events, monthStart, getMonthEnd(monthStart));
}

/**
 * `toScheduleItems`를 달이 아닌 임의 범위(`from`~`to`, 양 끝 포함)로 한다.
 * 홈 공고 일정이 4주 범위로 쓴다(S15P31A303-669).
 */
export function toScheduleItemsInRange(
  events: ScheduleEventResponse[],
  from: DateKey,
  to: DateKey,
): ScheduleItem[] {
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
      applicationId: event.applicationId ?? null,
      event: event.event,
      eventName: getCalendarEventName(event),
    };
    const periodKey = getPeriodKey(event.eventId);
    const isAfterFrom = event.date >= from;
    const isBeforeTo = event.date <= to;

    if (event.point === null) {
      if (isAfterFrom && isBeforeTo) {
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
          periodStart: { date: event.date, time: event.time },
          periodEnd: { date: event.date, time: event.time },
        });
      }
    } else if (event.point === 'START') {
      const item: ScheduleItem = {
        ...base,
        id: event.eventId,
        start: isAfterFrom ? event.date : from,
        end: to,
        startTime: isAfterFrom ? event.time : null,
        endTime: null,
        hasStart: isAfterFrom,
        hasEnd: false,
        isSingleDay: false,
        periodStart: { date: event.date, time: event.time },
        periodEnd: null,
      };
      items.push(item);
      openPeriods.set(periodKey, item);
    } else {
      const open = openPeriods.get(periodKey);
      openPeriods.delete(periodKey);
      const item: ScheduleItem = open ?? {
        ...base,
        id: event.eventId,
        start: from,
        end: to,
        startTime: null,
        endTime: null,
        hasStart: false,
        hasEnd: false,
        isSingleDay: false,
        periodStart: null,
        periodEnd: null,
      };
      item.periodEnd = { date: event.date, time: event.time };
      if (isBeforeTo) {
        item.end = event.date;
        item.endTime = event.time;
        item.hasEnd = true;
      }
      if (!open) {
        items.push(item);
      }
    }
  }
  // 두 점이 모두 같은 쪽 범위 밖이면(범위와 겹치지 않는 기간) 그리지 않는다.
  return sortScheduleItems(items.filter((item) => item.start <= item.end));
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

/** 한 주 칸에 그리는 막대 줄 수(Figma 11/11 확정: 6주 달도 스크롤 없이 들어가는 한계). */
export const MONTH_LANE_LIMIT = 3;

/** 한 주에 실제로 그리는 막대와, 칸마다 그리지 못해 「+n」으로 보일 수. */
export interface WeekLayout {
  segments: WeekSegment[];
  /** 칸 번호(0~6) → 그리지 못한 일정 수. 0이면 넣지 않는다 */
  hiddenCounts: Map<number, number>;
}

/**
 * 한 주 막대를 3줄 안에 넣는다(-670).
 * - 1·2번째 줄은 그대로 그린다.
 * - 3번째 줄 막대는, 걸친 날 중 일정이 4개 이상인 날이 있으면 그리지 않는다. 그 자리에 「+n」이 들어간다.
 * - 4번째 줄부터는 그리지 않는다.
 * 그리지 못한 일정은 칸마다 세어 3번째 줄 자리의 「+n」으로 보인다.
 */
export function layoutWeekSegments(
  items: ScheduleItem[],
  weekStart: DateKey,
  laneLimit = MONTH_LANE_LIMIT,
): WeekLayout {
  const all = listWeekSegments(items, weekStart);
  const dayCounts = Array<number>(7).fill(0);
  for (const segment of all) {
    for (let column = segment.startColumn; column <= segment.endColumn; column += 1) {
      dayCounts[column] += 1;
    }
  }
  const lastLane = laneLimit - 1;
  const segments = all.filter((segment) => {
    if (segment.lane < lastLane) {
      return true;
    }
    if (segment.lane > lastLane) {
      return false;
    }
    return dayCounts
      .slice(segment.startColumn, segment.endColumn + 1)
      .every((count) => count <= laneLimit);
  });
  const hiddenCounts = new Map<number, number>();
  for (let column = 0; column < 7; column += 1) {
    const shown = segments.filter(
      (segment) => segment.startColumn <= column && segment.endColumn >= column,
    ).length;
    if (dayCounts[column] > shown) {
      hiddenCounts.set(column, dayCounts[column] - shown);
    }
  }
  return { segments, hiddenCounts };
}

/** 그날 걸친 일정. 순서는 달력과 같다. */
export function filterDayScheduleItems(items: ScheduleItem[], date: DateKey): ScheduleItem[] {
  return sortScheduleItems(items.filter((item) => item.start <= date && item.end >= date));
}

/**
 * 달력 막대 글자. 「공고 이름 + 일정 이름」을 띄어 쓴다(Figma C5안: '제주 매입 서류 제출', '전세 발표',
 * '경기 매입임대 접수'). 하루짜리 일정도 공고 이름을 붙인다(-670).
 */
export function getScheduleTitle(item: ScheduleItem): string {
  return `${item.noticeTitle} ${item.eventName}`;
}

function formatPoint({ date, time }: SchedulePointValue): string {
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
 * 달 밖의 끝점도 받았으면 실제 날짜를 보인다: '10.01 (목) 10:00 ~ 12.31 (목)'. 받지 못한 끝은 비운다.
 */
export function getScheduleDateText(item: ScheduleItem, today: DateKey): string {
  const range = item.isSingleDay
    ? formatPoint({ date: item.start, time: item.startTime })
    : [
        item.periodStart ? formatPoint(item.periodStart) : '',
        '~',
        item.periodEnd ? formatPoint(item.periodEnd) : '',
      ]
        .filter(Boolean)
        .join(' ');
  const note = getTodayNote(item, today);
  return note ? `${range} · ${note}` : range;
}

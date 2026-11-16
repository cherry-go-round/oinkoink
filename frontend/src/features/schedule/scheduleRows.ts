// 그날 일정 줄(S15P31A303-669 홈 공고 일정, -670 일정 탭 그날 카드. Figma 「홈 공고 일정 · 일정 탭 다듬기 시안」 M6-b).
// 윗줄 「● 일정 종류」, 가운데 공고 이름, 아래 줄 「시각 + 동작」. D-day는 쓰지 않고,
// 마감·발표 등이 오늘이면 아래 줄 앞에 「오늘」을 붙인다(11/11 사용자 요청 -670).

import { getScheduleEventCodeName } from '@/features/noticeDetail/labels';
import { formatMonthDotDayWeekday, type DateKey } from '@/utils/date';

import type { ScheduleItem, SchedulePointValue } from './types';

/** 홈에서 한 번에 보이는 줄 수. 나머지는 「외 n건 일정 탭에서 보기」. */
export const HOME_DAY_ROW_LIMIT = 3;

// 하루짜리 일정의 동작. 없는 코드는 마감 성격(신청 취소 마감·주택 물색 마감·서류 제출 등)으로 본다.
const SINGLE_DAY_ACTIONS: Record<string, string> = {
  NOTICE: '공고',
  DOC_TARGET_ANNOUNCE: '발표',
  WINNER_ANNOUNCE: '발표',
  CONTRACT: '계약',
  MOVE_IN: '입주',
};

/** 윗줄 일정 종류. 관심 지역은 「접수」, 내 신청은 공고 상세와 같은 이름(「당첨자 발표」 등). */
export function getScheduleKindLabel(item: ScheduleItem): string {
  return getScheduleEventCodeName(item.event, item.eventName);
}

function joinTime(time: string | null, action: string): string {
  return time ? `${time} ${action}` : action;
}

function prefixToday(text: string, isToday: boolean): string {
  return isToday ? `오늘 ${text}` : text;
}

/** 마감. 마감 날이 오늘이면 「오늘 18:00 마감」. */
function formatDeadline(point: SchedulePointValue, today: DateKey): string {
  return prefixToday(joinTime(point.time, '마감'), point.date === today);
}

/**
 * 아래 줄. `date`는 고른 날, `today`는 오늘이다.
 * - 하루짜리: 「14:00 발표」·「10:00 계약」·「18:00 마감」. 모르는 코드(기타)는 시각만.
 * - 기간 첫날: 「10:00 시작 · 11.16 (월) 18:00 마감」
 * - 기간 중간 날: 「11.16 (월) 18:00 마감」
 * - 기간 마지막 날: 「18:00 마감」
 * 시각이 없으면 시각만 빼고, 받지 못한 끝은 쓰지 않는다.
 * 하루짜리 일정·마감이 오늘이면 앞에 「오늘」을 붙인다(「오늘 10:00 발표」·「오늘 18:00 마감」).
 */
export function getScheduleDetailText(item: ScheduleItem, date: DateKey, today: DateKey): string {
  if (item.isSingleDay) {
    // 기타(OTHER)·모르는 코드는 코드 이름이 없어 빈 값이 된다.
    if (!getScheduleEventCodeName(item.event, '')) {
      return item.startTime ?? '';
    }
    return prefixToday(
      joinTime(item.startTime, SINGLE_DAY_ACTIONS[item.event] ?? '마감'),
      date === today,
    );
  }
  const { periodStart, periodEnd } = item;
  const isFirstDay = periodStart?.date === date;
  const isLastDay = periodEnd?.date === date;
  if (isLastDay && periodEnd) {
    const deadline = formatDeadline(periodEnd, today);
    return isFirstDay && periodStart
      ? `${joinTime(periodStart.time, '시작')} · ${deadline}`
      : deadline;
  }
  // 마감 날이 오늘이면 날짜 대신 「오늘」만 쓴다.
  let endText = '';
  if (periodEnd) {
    endText =
      periodEnd.date === today
        ? formatDeadline(periodEnd, today)
        : `${formatMonthDotDayWeekday(periodEnd.date)} ${formatDeadline(periodEnd, today)}`;
  }
  if (isFirstDay && periodStart) {
    const startText = joinTime(periodStart.time, '시작');
    return endText ? `${startText} · ${endText}` : startText;
  }
  return endText;
}

/** 줄을 누르면 가는 화면. */
export type ScheduleItemRoute =
  | { pathname: '/announcements/[id]'; params: { id: string } }
  | { pathname: '/applications/[applicationId]'; params: { applicationId: string } }
  | {
      pathname: '/applications/[applicationId]/tasks';
      params: { applicationId: string; tab: 'documents' };
    };

/**
 * 줄을 누르면 가는 곳. 일정 탭(`getScheduleLink`)과 같다.
 * 내 신청은 신청 상세(서류 제출은 할 일 화면 「서류」 탭, -840), 관심 지역 공고는 공고 상세.
 * A21에는 신청 기록 id가 없어 B1의 「공고 id → 신청 기록 id」로 찾고, 못 찾으면 공고 상세로 간다.
 */
export function getScheduleItemRoute(
  item: ScheduleItem,
  applicationIdByNoticeId: ReadonlyMap<string, string>,
): ScheduleItemRoute {
  const applicationId =
    item.kind === 'mine'
      ? (item.applicationId ?? applicationIdByNoticeId.get(item.noticeId) ?? null)
      : null;
  if (applicationId === null) {
    return { pathname: '/announcements/[id]', params: { id: item.noticeId } };
  }
  if (item.event === 'DOC_SUBMIT') {
    return {
      pathname: '/applications/[applicationId]/tasks',
      params: { applicationId, tab: 'documents' },
    };
  }
  return { pathname: '/applications/[applicationId]', params: { applicationId } };
}

/** 마감 시점. 받지 못한 끝은 가장 늦은 것으로 본다. */
function getDeadlineKey(item: ScheduleItem): string {
  const end = item.periodEnd ?? (item.isSingleDay ? item.periodStart : null);
  return end ? `${end.date} ${end.time ?? '99:99'}` : '9999-99-99';
}

/** 그날 줄 순서: 내 신청 먼저, 그 안에서 마감이 빠른 순. */
export function sortDayItems(items: ScheduleItem[]): ScheduleItem[] {
  return [...items].sort(
    (a, b) =>
      Number(a.kind === 'interest') - Number(b.kind === 'interest') ||
      getDeadlineKey(a).localeCompare(getDeadlineKey(b)) ||
      a.id.localeCompare(b.id),
  );
}

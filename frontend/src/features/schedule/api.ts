// 일정 탭 API. 내 신청 일정은 -254, 관심 지역 공고 접수는 A21로 한 달씩 부른다(S15P31A303-324).
// mock 모드에서는 api/mocks가 홈 A21 mock과 같은 일정으로 답한다.

import { requestApi } from '@/api/client';
import { getAsOfDate } from '@/features/announcements/receipt';
import type { HomeScheduleResponse } from '@/features/home/types';
import { getMonthEnd, type DateKey } from '@/utils/date';

import { toScheduleItems, type ScheduleEventResponse } from './schedulePeriods';
import type { MonthSchedules, PreparationScheduleResponse } from './types';

/** -254 공고 일정을 A21 점 일정 모양으로 바꾼다. 직접 할 일(CUSTOM)은 일정 탭에서 쓰지 않아 뺀다. */
function toMyScheduleEvents(
  events: PreparationScheduleResponse['events'],
): ScheduleEventResponse[] {
  return events.flatMap((event) =>
    event.source === 'NOTICE' && event.noticeId && event.event
      ? [
          {
            eventId: event.eventId,
            date: event.date,
            time: event.time,
            event: event.event,
            point: event.point,
            sourceLabel: event.title,
            noticeId: event.noticeId,
            noticeTitle: event.noticeTitle ?? '',
            isMyApplication: true,
            applicationId: event.applicationId,
          },
        ]
      : [],
  );
}

/**
 * 한 달 일정. 두 API 모두 그달과 겹치는 기간은 시작·끝이 달 밖이어도 준다.
 * regionCodes(5자리 지역 코드)가 비면 관심 지역 공고는 전국.
 */
export async function listMonthSchedules(
  monthStart: DateKey,
  regionCodes: string[],
): Promise<MonthSchedules> {
  const [mine, notices] = await Promise.all([
    requestApi<PreparationScheduleResponse>('GET', '/me/preparation/schedules', {
      query: { month: monthStart.slice(0, 7) },
    }),
    requestApi<HomeScheduleResponse>('GET', '/me/home/schedules', {
      query: {
        from: monthStart,
        to: getMonthEnd(monthStart),
        region: regionCodes,
        includeOverlapping: true,
      },
    }),
  ]);
  // 내 신청 공고의 일정은 -254가 신청 구분·취소까지 걸러 준다. A21에서는 관심 지역 공고만 쓴다.
  const interestEvents = notices.events.filter((event) => !event.isMyApplication);
  return {
    today: getAsOfDate(mine.asOf),
    items: toScheduleItems([...toMyScheduleEvents(mine.events), ...interestEvents], monthStart),
  };
}

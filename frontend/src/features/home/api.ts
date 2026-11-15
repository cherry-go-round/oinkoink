// 홈 API(A20·A21). 컴포넌트마다 따로 부르고, 응답을 화면용 타입으로 바꾼다.
// mock 모드에서는 api/mocks가 같은 모양으로 답한다.

import { requestApi } from '@/api/client';
import { toScheduleItemsInRange } from '@/features/schedule/schedulePeriods';
import type { ScheduleItem } from '@/features/schedule/types';
import type { DateKey } from '@/utils/date';

import { getAsOfDate } from '@/utils/date';
import type { NoticeSummary, HomeScheduleResponse } from './types';

/** A20 「내게 맞는 공고」 세 칸(접수 전·접수 중·접수 마감). regionCodes가 비면 전국. */
export function getHomeNoticeCounts(regionCodes: string[]): Promise<NoticeSummary> {
  return requestApi<NoticeSummary>('GET', '/me/home/notice-counts', {
    query: { region: regionCodes },
  });
}

export interface HomeSchedules {
  today: DateKey;
  items: ScheduleItem[];
}

/**
 * A21 주간 달력 일정. from·to는 포함, 최대 31일. regionCodes(5자리 지역 코드)가 비면 전국.
 * 관심 지역 공고는 접수 기간 내내 보이도록 범위를 걸친 기간의 시작·끝도 받아(`includeOverlapping`)
 * 일정 탭처럼 기간으로 묶는다. 내 신청 일정이 있는 공고는 관심 지역 일정을 빼 한 번만 보인다(-669).
 */
export async function listHomeSchedules(
  from: DateKey,
  to: DateKey,
  regionCodes: string[],
): Promise<HomeSchedules> {
  const response = await requestApi<HomeScheduleResponse>('GET', '/me/home/schedules', {
    query: { from, to, region: regionCodes, includeOverlapping: true },
  });
  const myNoticeIds = new Set(
    response.events.filter((event) => event.isMyApplication).map((event) => event.noticeId),
  );
  const events = response.events.filter(
    (event) => event.isMyApplication || !myNoticeIds.has(event.noticeId),
  );
  return {
    today: getAsOfDate(response.asOf),
    items: toScheduleItemsInRange(events, from, to),
  };
}

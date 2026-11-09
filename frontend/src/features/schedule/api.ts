// 일정 탭 API. 홈과 같은 A21을 한 달(1일~마지막 날, 최대 31일)로 부른다.
// mock 모드에서는 api/mocks가 홈 A21 mock으로 답한다.

import { requestApi } from '@/api/client';
import { getAsOfDate } from '@/features/announcements/receipt';
import type { HomeScheduleResponse } from '@/features/home/types';
import { getMonthEnd, type DateKey } from '@/utils/date';

import { toScheduleItems } from './schedulePeriods';
import type { MonthSchedules } from './types';

/** A21 한 달 일정. regionCodes(5자리 지역 코드)가 비면 전국. 내 신청 일정은 지역과 상관없이 온다. */
export async function listMonthSchedules(
  monthStart: DateKey,
  regionCodes: string[],
): Promise<MonthSchedules> {
  const response = await requestApi<HomeScheduleResponse>('GET', '/me/home/schedules', {
    query: { from: monthStart, to: getMonthEnd(monthStart), region: regionCodes },
  });
  return {
    today: getAsOfDate(response.asOf),
    items: toScheduleItems(response.events, monthStart),
  };
}

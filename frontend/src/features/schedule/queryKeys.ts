// 일정 탭 서버 데이터의 react-query 키.

import type { DateKey } from '@/utils/date';

export const scheduleKeys = {
  all: ['schedule'] as const,
  /** A21 한 달 일정. 달·관심 지역마다 따로 둔다 */
  month: (monthStart: DateKey, regionCodes: string[]) =>
    ['schedule', 'month', monthStart, regionCodes] as const,
};

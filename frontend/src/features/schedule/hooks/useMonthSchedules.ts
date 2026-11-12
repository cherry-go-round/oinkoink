import { useQuery } from '@tanstack/react-query';

import { ApiError } from '@/api/client';
import type { DateKey } from '@/utils/date';

import { listMonthSchedules } from '../api';
import { scheduleKeys } from '../queryKeys';

interface MonthSchedulesOptions {
  /** 관심 지역을 읽기 전에는 부르지 않는다. */
  isEnabled: boolean;
  /** 개발용: mock 모드에서 불러오기 실패 화면을 본다. */
  isMockFailure: boolean;
}

/** 일정 탭 한 달 일정(-254 내 신청 일정 + A21 관심 지역 공고 접수). */
export function useMonthSchedules(
  monthStart: DateKey,
  regionCodes: string[],
  { isEnabled, isMockFailure }: MonthSchedulesOptions,
) {
  return useQuery({
    queryKey: [...scheduleKeys.month(monthStart, regionCodes), isMockFailure],
    queryFn: () => {
      if (isMockFailure) {
        throw new ApiError(500, 'INTERNAL_ERROR', '개발용 불러오기 실패');
      }
      return listMonthSchedules(monthStart, regionCodes);
    },
    enabled: isEnabled,
    retry: isMockFailure ? false : undefined,
  });
}

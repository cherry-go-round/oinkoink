// 홈 세 영역의 서버 호출(명세 「홈 호출 구성」). 관심 지역을 읽기 전에는 A20·A21을 부르지 않는다.

import { keepPreviousData, useQuery } from '@tanstack/react-query';

import type { DateKey } from '@/utils/date';

import { getHomeNoticeCounts, listHomeApplications, listHomeSchedules } from '../api';
import { homeKeys } from '../queryKeys';

/** 내게 맞는 공고(A20). */
export function useHomeNoticeCounts(regionCodes: string[], isEnabled: boolean) {
  return useQuery({
    queryKey: homeKeys.noticeCounts(regionCodes),
    queryFn: () => getHomeNoticeCounts(regionCodes),
    enabled: isEnabled,
  });
}

/** 공고 일정(A21). 다시 부르는 동안에는 이전 일정을 두어 달력이 사라지지 않게 한다. */
export function useHomeSchedules(
  from: DateKey,
  to: DateKey,
  regionCodes: string[],
  isEnabled: boolean,
) {
  return useQuery({
    queryKey: homeKeys.schedules(from, to, regionCodes),
    queryFn: () => listHomeSchedules(from, to, regionCodes),
    enabled: isEnabled,
    placeholderData: keepPreviousData,
  });
}

/** 내 공고(B1). */
export function useHomeApplications(isEnabled: boolean) {
  return useQuery({
    queryKey: homeKeys.applications(),
    queryFn: listHomeApplications,
    enabled: isEnabled,
  });
}

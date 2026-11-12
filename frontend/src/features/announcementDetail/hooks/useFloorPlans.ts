import { useQuery } from '@tanstack/react-query';

import { getRequestState } from '@/api/queryState';

import { listFloorPlans } from '../api';
import { noticeDetailKeys } from '../queryKeys';

/** 이미지 서명 주소(5분)가 닫히기 전에 다시 받는다. */
const FLOOR_PLAN_STALE_MS = 4 * 60 * 1000;

/** 공고 평면도(A30, -628). 공고 단위라 신청 구분이 바뀌어도 다시 부르지 않는다. */
export function useFloorPlans(noticeId: string) {
  const query = useQuery({
    queryKey: noticeDetailKeys.floorPlans(noticeId),
    queryFn: () => listFloorPlans(noticeId),
    staleTime: FLOOR_PLAN_STALE_MS,
  });
  return getRequestState(query);
}

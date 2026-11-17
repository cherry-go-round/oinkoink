import { useQuery } from '@tanstack/react-query';

import { getRequestState } from '@/api/queryState';

import { getRecruitUnit } from '../api';
import { noticeDetailKeys } from '../queryKeys';

/** 주택 상세. 주택이나 신청 구분이 바뀔 때만 다시 부른다. */
export function useRecruitUnit(noticeId: string, recruitUnitId: string, trackId: string | null) {
  const query = useQuery({
    queryKey: noticeDetailKeys.recruitUnit(noticeId, recruitUnitId, trackId),
    queryFn: () => getRecruitUnit(noticeId, recruitUnitId, trackId),
  });
  return getRequestState(query);
}

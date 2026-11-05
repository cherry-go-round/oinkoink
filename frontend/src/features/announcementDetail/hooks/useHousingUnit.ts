import { useQuery } from '@tanstack/react-query';

import { getRequestState } from '@/api/queryState';

import { getHousingUnit } from '../api';
import { noticeDetailKeys } from '../queryKeys';

/** 주택 상세. 주택이나 신청 구분이 바뀔 때만 다시 부른다. */
export function useHousingUnit(noticeId: string, recruitUnitId: string, trackId: string | null) {
  const query = useQuery({
    queryKey: noticeDetailKeys.housingUnit(noticeId, recruitUnitId, trackId),
    queryFn: () => getHousingUnit(noticeId, recruitUnitId, trackId),
  });
  return getRequestState(query);
}

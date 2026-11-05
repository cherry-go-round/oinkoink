import { useQuery } from '@tanstack/react-query';

import { getRequestState } from '@/api/queryState';

import { listHousingUnits } from '../api';
import { noticeDetailKeys } from '../queryKeys';

/** 주택 탭 목록. 보는 신청 구분(trackId)이 바뀌면 다시 부른다. 모르면 null로 전체를 부른다. */
export function useHousingUnits(noticeId: string, trackId: string | null) {
  const query = useQuery({
    queryKey: noticeDetailKeys.housingUnits(noticeId, trackId),
    queryFn: () => listHousingUnits(noticeId, trackId),
  });
  return getRequestState(query);
}

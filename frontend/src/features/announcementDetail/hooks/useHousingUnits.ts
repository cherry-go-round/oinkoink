import { useKeyedRequest } from '@/hooks/useKeyedRequest';

import { listHousingUnits } from '../api';

/** 주택 탭 목록. 보는 신청 구분(trackId)이 바뀌면 다시 부른다. 모르면 null로 전체를 부른다. */
export function useHousingUnits(noticeId: string, trackId: string | null) {
  return useKeyedRequest(`${noticeId}|${trackId ?? 'ALL'}`, () =>
    listHousingUnits(noticeId, trackId),
  );
}

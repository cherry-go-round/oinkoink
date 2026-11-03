import { useKeyedRequest } from '@/hooks/useKeyedRequest';

import { getHousingUnit } from '../api';

/** 주택 상세. 주택이나 신청 구분이 바뀔 때만 다시 부른다. */
export function useHousingUnit(noticeId: string, recruitUnitId: string, trackId: string | null) {
  return useKeyedRequest(`${noticeId}|${recruitUnitId}|${trackId ?? 'ALL'}`, () =>
    getHousingUnit(noticeId, recruitUnitId, trackId),
  );
}

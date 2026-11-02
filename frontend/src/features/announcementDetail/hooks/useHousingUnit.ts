import { getHousingUnit } from '../api';
import { useKeyedRequest } from './useKeyedRequest';

/** 주택 상세. 주택이 바뀔 때만 다시 부른다. */
export function useHousingUnit(noticeId: string, unitId: string) {
  return useKeyedRequest(`${noticeId}|${unitId}`, () => getHousingUnit(noticeId, unitId));
}

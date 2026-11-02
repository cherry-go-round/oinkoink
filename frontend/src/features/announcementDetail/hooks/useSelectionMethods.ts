import { useKeyedRequest } from '@/hooks/useKeyedRequest';

import { getSelectionMethods } from '../api';
import type { MockAnalysisScenarioKey } from '../mocks';

/** 공고의 선정 방식(A5). 사용자 판정과 무관해 공고가 바뀔 때만 다시 부른다. */
export function useSelectionMethods(noticeId: string, scenario: MockAnalysisScenarioKey) {
  return useKeyedRequest(`${noticeId}|${scenario}`, () => getSelectionMethods(noticeId, scenario));
}

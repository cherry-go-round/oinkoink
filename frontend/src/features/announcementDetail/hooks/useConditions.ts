import { useKeyedRequest } from '@/hooks/useKeyedRequest';

import { getConditions } from '../api';
import type { MockAnalysisScenarioKey } from '../mocks';

/** 보는 경로의 조건별 판정(A3). 경로(assessmentId)가 바뀌면 다시 부른다. */
export function useConditions(assessmentId: string | null, scenario: MockAnalysisScenarioKey) {
  return useKeyedRequest(assessmentId && `${assessmentId}|${scenario}`, () =>
    getConditions(assessmentId!, scenario),
  );
}

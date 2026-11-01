import { getConditions } from '../api';
import type { MockAnalysisScenarioKey } from '../mocks';
import { useKeyedRequest } from './useKeyedRequest';

/** 보는 경로의 조건별 판정(A3). 경로(evaluationId)가 바뀌면 다시 부른다. */
export function useConditions(evaluationId: string | null, scenario: MockAnalysisScenarioKey) {
  return useKeyedRequest(evaluationId && `${evaluationId}|${scenario}`, () =>
    getConditions(evaluationId!, scenario),
  );
}

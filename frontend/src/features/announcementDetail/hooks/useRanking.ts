import { getRanking } from '../api';
import type { MockAnalysisScenarioKey } from '../mocks';
import { useKeyedRequest } from './useKeyedRequest';

/** 보는 경로의 예상 순위·가점(A4). 경로가 바뀌면 다시 부른다. */
export function useRanking(evaluationId: string | null, scenario: MockAnalysisScenarioKey) {
  return useKeyedRequest(evaluationId && `${evaluationId}|${scenario}`, () =>
    getRanking(evaluationId!, scenario),
  );
}

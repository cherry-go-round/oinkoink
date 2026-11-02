import { useKeyedRequest } from '@/hooks/useKeyedRequest';

import { getRanking } from '../api';
import type { MockAnalysisScenarioKey } from '../mocks';

/** 보는 경로의 예상 순위·가점(A4). 경로가 바뀌면 다시 부른다. */
export function useRanking(assessmentId: string | null, scenario: MockAnalysisScenarioKey) {
  return useKeyedRequest(assessmentId && `${assessmentId}|${scenario}`, () =>
    getRanking(assessmentId!, scenario),
  );
}

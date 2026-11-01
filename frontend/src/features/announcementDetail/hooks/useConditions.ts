import { useEffect, useState } from 'react';

import { getConditions } from '../api';
import type { MockAnalysisScenarioKey } from '../mocks';
import type { ConditionsResponse } from '../types';

/**
 * 보는 경로의 조건별 판정(A3)을 불러온다. 경로(evaluationId)가 바뀌면 다시 부른다.
 * 불러오는 동안에는 이전 경로 결과를 보여 주지 않도록 null을 돌려준다.
 */
export function useConditions(evaluationId: string | null, scenario: MockAnalysisScenarioKey) {
  const [loaded, setLoaded] = useState<{ key: string; data: ConditionsResponse } | null>(null);
  const requestKey = `${evaluationId}|${scenario}`;

  useEffect(() => {
    if (!evaluationId) {
      return;
    }
    let isCancelled = false;
    // TODO(S15P31A303-179): 실패하면 1단계 자리에 다시 시도를 보여 준다.
    getConditions(evaluationId, scenario).then((data) => {
      if (!isCancelled) {
        setLoaded({ key: requestKey, data });
      }
    });
    return () => {
      isCancelled = true;
    };
  }, [evaluationId, scenario, requestKey]);

  return loaded?.key === requestKey ? loaded.data : null;
}

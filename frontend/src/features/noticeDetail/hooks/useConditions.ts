import { useQuery } from '@tanstack/react-query';

import { getRequestState } from '@/api/queryState';

import { getConditions } from '../api';
import type { MockAssessmentScenarioKey } from '../mocks';
import { noticeDetailKeys } from '../queryKeys';

/** 보는 경로의 조건별 판정(A3). 경로(assessmentId)가 바뀌면 다시 부르고, 경로가 없으면 부르지 않는다. */
export function useConditions(assessmentId: string | null, scenario: MockAssessmentScenarioKey) {
  const query = useQuery({
    queryKey: noticeDetailKeys.conditions(assessmentId, scenario),
    queryFn: () => getConditions(assessmentId!, scenario),
    enabled: assessmentId !== null,
  });
  // 판정은 다시 받다 실패하면 이전 판정을 보이지 않는다(COM-04).
  return getRequestState(query, { hidesDataOnError: true });
}

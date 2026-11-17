import { useQuery } from '@tanstack/react-query';

import { getRequestState } from '@/api/queryState';

import { getRanking } from '../api';
import type { MockAssessmentScenarioKey } from '../mocks';
import { noticeDetailKeys } from '../queryKeys';

/** 보는 경로의 예상 순위·가점(A4). 경로가 바뀌면 다시 부르고, 경로가 없으면 부르지 않는다. */
export function useRanking(assessmentId: string | null, scenario: MockAssessmentScenarioKey) {
  const query = useQuery({
    queryKey: noticeDetailKeys.ranking(assessmentId, scenario),
    queryFn: () => getRanking(assessmentId!, scenario),
    enabled: assessmentId !== null,
  });
  // 판정은 다시 받다 실패하면 이전 판정을 보이지 않는다(COM-04).
  return getRequestState(query, { hidesDataOnError: true });
}

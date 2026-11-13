import { useQuery } from '@tanstack/react-query';

import { getRequestState } from '@/api/queryState';

import { getSelectionMethods } from '../api';
import type { MockAssessmentScenarioKey } from '../mocks';
import { noticeDetailKeys } from '../queryKeys';

/** 공고의 선정 방식(A5). 사용자 판정과 무관해 공고가 바뀔 때만 다시 부른다. */
export function useSelectionMethods(noticeId: string, scenario: MockAssessmentScenarioKey) {
  const query = useQuery({
    queryKey: noticeDetailKeys.selectionMethods(noticeId, scenario),
    queryFn: () => getSelectionMethods(noticeId, scenario),
  });
  return getRequestState(query);
}

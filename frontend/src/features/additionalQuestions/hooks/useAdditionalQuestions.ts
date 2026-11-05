import { useQuery } from '@tanstack/react-query';

import type { MockAnalysisScenarioKey } from '@/features/announcementDetail/mocks';

import { getAdditionalQuestions } from '../api';
import { additionalQuestionKeys } from '../queryKeys';

/** 입구 카드의 남은 질문(A22). 판정 결과가 있을 때만 부른다. 실패하면 입구 카드를 숨긴다. */
export function useAdditionalQuestions(
  noticeId: string,
  isEnabled: boolean,
  scenario: MockAnalysisScenarioKey,
) {
  const query = useQuery({
    queryKey: additionalQuestionKeys.list(noticeId, scenario),
    queryFn: () => getAdditionalQuestions(noticeId, undefined, scenario),
    enabled: isEnabled,
  });
  return query.data?.questions ?? [];
}

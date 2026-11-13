import { useMutation, useQueryClient } from '@tanstack/react-query';

import { checkDirectCondition, uncheckDirectCondition } from '../api';
import { replaceDirectCheck } from '../directChecks';
import type { MockAssessmentScenarioKey } from '../mocks';
import { noticeDetailKeys } from '../queryKeys';
import type { ConditionsResponse } from '../types';

interface DirectCheckChange {
  assessmentId: string;
  conditionId: string;
  checked: boolean;
}

/**
 * 직접 확인 줄 「해당 없음」 체크 저장(A31·A32, -485). 보는 경로의 A3 화면을 먼저 바꾸고 저장한다.
 * 저장이 실패하면 되돌리고 `onSaveError`를 부른다(서류 체크와 같은 방식).
 * 같은 결격 규칙이 다른 경로에도 있으면 그 줄도 체크되므로, 끝나면 모든 경로의 A3를 새로 받는다.
 */
export function useDirectChecks(
  assessmentId: string | null,
  scenario: MockAssessmentScenarioKey,
  onSaveError: () => void,
) {
  const queryClient = useQueryClient();
  const conditionsKey = noticeDetailKeys.conditions(assessmentId, scenario);

  const mutation = useMutation({
    mutationFn: (change: DirectCheckChange) =>
      change.checked
        ? checkDirectCondition(change.assessmentId, change.conditionId)
        : uncheckDirectCondition(change.assessmentId, change.conditionId),
    onMutate: async ({ conditionId, checked }) => {
      await queryClient.cancelQueries({ queryKey: conditionsKey });
      const previous = queryClient.getQueryData<ConditionsResponse>(conditionsKey);
      if (previous) {
        queryClient.setQueryData(conditionsKey, replaceDirectCheck(previous, conditionId, checked));
      }
      return { previous };
    },
    onError: (_error, _change, context) => {
      if (context?.previous) {
        queryClient.setQueryData(conditionsKey, context.previous);
      }
      onSaveError();
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: noticeDetailKeys.allConditions }),
  });

  /** 체크(`checked` true)는 A31, 체크 풀기(false)는 A32. 보는 경로가 없으면 아무것도 하지 않는다 */
  function saveDirectCheck(conditionId: string, checked: boolean) {
    if (assessmentId) {
      mutation.mutate({ assessmentId, conditionId, checked });
    }
  }

  return { saveDirectCheck };
}

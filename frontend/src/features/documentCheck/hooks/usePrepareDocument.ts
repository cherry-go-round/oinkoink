import { useMutation, useQueryClient } from '@tanstack/react-query';

import { applicationKeys } from '@/features/housingApplication/queryKeys';

import { saveDocumentCheck } from '../api';
import { documentCheckKeys } from '../queryKeys';
import type { ApplicationDocument, DocumentCheckState } from '../types';

/** 서류 상세에서 고를 수 있는 저장 상태. 준비 전으로 되돌리기는 서류 탭 체크 칸에서 한다. */
type PreparedState = Exclude<DocumentCheckState, 'UNPREPARED'>;

/**
 * 서류 상세의 「준비 완료」·「마이데이터로 대체」(B16). 여러 사람이 내는 서류는 모든 사람을 한 번에 저장한다(11/10 결정).
 * `mutate()`는 준비 완료, `mutate('REPLACED_BY_MYMY')`는 마이데이터로 대체다(11/16 안 1, -840).
 * 저장하고 서류·다음 할 일·신청 목록을 다시 받은 뒤 onPrepared를 부른다.
 */
export function usePrepareDocument(
  applicationId: string,
  requirementId: string,
  document: ApplicationDocument | null,
  onPrepared: () => void,
) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (state: PreparedState = 'PREPARED') => {
      if (!document) {
        return;
      }
      for (const target of document.targets) {
        await saveDocumentCheck(applicationId, {
          requirementId,
          stage: document.stage,
          targetKey: target.targetKey,
          state,
          issuedOn: null,
        });
      }
    },
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: documentCheckKeys.all }),
        queryClient.invalidateQueries({ queryKey: applicationKeys.nextTasks(applicationId) }),
        queryClient.invalidateQueries({ queryKey: ['application', 'list'] }),
      ]);
      onPrepared();
    },
  });
}

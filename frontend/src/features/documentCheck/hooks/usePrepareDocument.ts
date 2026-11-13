import { useMutation, useQueryClient } from '@tanstack/react-query';

import { applicationKeys } from '@/features/housingApplication/queryKeys';

import { saveDocumentCheck } from '../api';
import { documentCheckKeys } from '../queryKeys';
import type { ApplicationDocument } from '../types';

/**
 * 서류 상세의 「준비 완료」(B16). 여러 사람이 내는 서류는 모든 사람을 한 번에 준비 완료로 저장한다(11/10 결정).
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
    mutationFn: async () => {
      if (!document) {
        return;
      }
      for (const target of document.targets) {
        await saveDocumentCheck(applicationId, {
          requirementId,
          stage: document.stage,
          targetKey: target.targetKey,
          state: 'PREPARED',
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

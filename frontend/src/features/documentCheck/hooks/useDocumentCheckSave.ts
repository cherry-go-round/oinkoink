import { useMutation, useQueryClient } from '@tanstack/react-query';

import { ApiError } from '@/api/client';
import { isMockApi } from '@/api/config';
import { applicationKeys } from '@/features/housingApplication/queryKeys';

import { saveDocumentCheck } from '../api';
import { replaceTargetStates } from '../checklist';
import { documentCheckKeys } from '../queryKeys';
import type {
  ApplicationDocument,
  ApplicationDocumentsResponse,
  DocumentCheckState,
} from '../types';

interface DocumentCheckSaveOptions {
  /** 개발용: mock 모드에서 저장 실패를 본다. */
  isMockSaveFailure: boolean;
  /** 실패해 체크를 되돌린 뒤 부른다. */
  onSaveFailed: () => void;
}

/** 서류 체크 저장(B16). 서류 × 사람마다 저장한다. 화면에 먼저 반영하고, 실패하면 되돌린다. */
export function useDocumentCheckSave(
  applicationId: string,
  { isMockSaveFailure, onSaveFailed }: DocumentCheckSaveOptions,
) {
  const queryClient = useQueryClient();
  const listKey = documentCheckKeys.list(applicationId);
  return useMutation({
    mutationFn: async ({
      document,
      targetKeys,
      state,
    }: {
      document: ApplicationDocument;
      targetKeys: string[];
      state: DocumentCheckState;
    }) => {
      if (isMockApi && isMockSaveFailure) {
        throw new ApiError(500, 'INTERNAL_ERROR', '개발용 저장 실패');
      }
      for (const targetKey of targetKeys) {
        await saveDocumentCheck(applicationId, {
          requirementId: document.requirementId,
          stage: document.stage,
          targetKey,
          state,
          issuedOn: null,
        });
      }
    },
    // 화면에 먼저 반영하고, 실패하면 되돌린다(Figma 「10 서류 체크 · 저장 실패」).
    onMutate: async ({ document, targetKeys, state }) => {
      await queryClient.cancelQueries({ queryKey: listKey });
      const previous = queryClient.getQueryData<ApplicationDocumentsResponse>(listKey);
      if (previous) {
        queryClient.setQueryData(
          listKey,
          replaceTargetStates(previous, document.requirementId, targetKeys, state),
        );
      }
      return { previous };
    },
    onError: (_error, _variables, context) => {
      if (context?.previous) {
        queryClient.setQueryData(listKey, context.previous);
      }
      onSaveFailed();
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: documentCheckKeys.all });
      queryClient.invalidateQueries({ queryKey: applicationKeys.nextTasks(applicationId) });
      queryClient.invalidateQueries({ queryKey: ['application', 'list'] });
    },
  });
}

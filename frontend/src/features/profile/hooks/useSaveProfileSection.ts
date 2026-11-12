import { useMutation, useQueryClient } from '@tanstack/react-query';

import { saveProfileSection } from '../api';
import { invalidateAssessmentQueries } from '../invalidateAssessmentQueries';
import type { SaveProfileSectionRequest } from '../types';
import { MY_PROFILE_QUERY_KEY } from './useMyProfile';

interface SaveProfileSectionOptions {
  /** 저장하고 내 프로필을 다시 받은 뒤 부른다. 화면은 내 정보로 돌아간다. */
  onSaved: () => void;
  onError: (error: Error) => void;
}

/** 내 정보 수정 영역 하나 저장. mutate에 그 영역의 본문을 넘긴다. */
export function useSaveProfileSection(
  step: number,
  { onSaved, onError }: SaveProfileSectionOptions,
) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (request: SaveProfileSectionRequest) => saveProfileSection(step, request),
    onSuccess: async () => {
      // 판정 결과는 BE가 다음 조회 때 새 입력으로 다시 낸다. 기다리지 않고 닫는다(-556).
      invalidateAssessmentQueries(queryClient);
      await queryClient.invalidateQueries({ queryKey: MY_PROFILE_QUERY_KEY });
      onSaved();
    },
    onError,
  });
}

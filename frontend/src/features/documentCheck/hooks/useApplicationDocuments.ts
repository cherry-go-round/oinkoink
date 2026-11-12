import { useQuery } from '@tanstack/react-query';

import { listApplicationDocuments } from '../api';
import { documentCheckKeys } from '../queryKeys';
import type { DocumentStage } from '../types';

/** 지금 단계의 서류 목록(B20). 서류 체크와 서류 상세가 같은 캐시를 쓴다. */
export function useApplicationDocuments(applicationId: string) {
  return useQuery({
    queryKey: documentCheckKeys.list(applicationId),
    queryFn: () => listApplicationDocuments(applicationId),
  });
}

/**
 * 지금 단계가 아닌 단계의 서류 목록(B20 `stage`). 서류 체크의 다음 단계 미리 보기(10-3)와
 * 그 미리 보기에서 들어온 서류 상세가 같은 캐시를 쓴다.
 */
export function useStageDocuments(
  applicationId: string,
  stage: DocumentStage | undefined,
  isEnabled: boolean,
) {
  return useQuery({
    queryKey: documentCheckKeys.preview(applicationId, stage ?? 'APPLY'),
    queryFn: () => listApplicationDocuments(applicationId, stage),
    enabled: isEnabled,
  });
}

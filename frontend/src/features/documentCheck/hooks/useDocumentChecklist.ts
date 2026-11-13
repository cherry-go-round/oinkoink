import { useQuery } from '@tanstack/react-query';

import { getHousingApplicationDetail, getNextTasks } from '@/features/housingApplication/api';
import { applicationKeys } from '@/features/housingApplication/queryKeys';

import { getDocumentProgress } from '../api';
import { documentCheckKeys } from '../queryKeys';
import { useApplicationDocuments, useStageDocuments } from './useApplicationDocuments';

/** 서류 체크 10의 조회: 서류 목록(B20)·다음 단계 미리 보기(B20 `stage`)·진행률(B22)·기록(B3)·다음 할 일(B17). */
export function useDocumentChecklist(applicationId: string) {
  const documentsQuery = useApplicationDocuments(applicationId);
  // 다음 단계 서류 미리 보기(10-3, -212). B20을 `nextStage`로 한 번 더 부른다. 실패하면 섹션만 숨긴다.
  const nextStage =
    documentsQuery.data?.documentInfo === 'AVAILABLE' ? documentsQuery.data.nextStage : null;
  const previewQuery = useStageDocuments(applicationId, nextStage ?? undefined, nextStage !== null);
  const progressQuery = useQuery({
    queryKey: documentCheckKeys.progress(applicationId),
    queryFn: () => getDocumentProgress(applicationId),
  });
  const detailQuery = useQuery({
    queryKey: applicationKeys.detail(applicationId),
    queryFn: () => getHousingApplicationDetail(applicationId),
  });
  const nextTasksQuery = useQuery({
    queryKey: applicationKeys.nextTasks(applicationId),
    queryFn: () => getNextTasks(applicationId),
  });
  return { documentsQuery, nextStage, previewQuery, progressQuery, detailQuery, nextTasksQuery };
}

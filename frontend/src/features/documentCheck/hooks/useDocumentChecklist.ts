import { useQuery } from '@tanstack/react-query';

import { getHousingApplicationDetail, getNextTasks } from '@/features/housingApplication/api';
import { applicationKeys } from '@/features/housingApplication/queryKeys';

import { getDocumentProgress } from '../api';
import { documentCheckKeys } from '../queryKeys';
import { useApplicationDocuments } from './useApplicationDocuments';

/**
 * 할 일 화면 서류 탭의 조회: 서류 목록(B20)·진행률(B22)·기록(B3)·다음 할 일(B17).
 * 서류 탭은 그 단계 서류만 보여서 다음 단계 미리 보기(B20 `stage`)는 부르지 않는다(11/16, -840).
 */
export function useDocumentChecklist(applicationId: string) {
  const documentsQuery = useApplicationDocuments(applicationId);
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
  return { documentsQuery, progressQuery, detailQuery, nextTasksQuery };
}

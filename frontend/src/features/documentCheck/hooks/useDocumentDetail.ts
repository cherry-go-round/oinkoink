import { useQuery } from '@tanstack/react-query';

import { getHousingApplicationDetail } from '@/features/housingApplication/api';
import { applicationKeys } from '@/features/housingApplication/queryKeys';

import { getDocumentDetail } from '../api';
import { documentCheckKeys } from '../queryKeys';
import { useApplicationDocuments } from './useApplicationDocuments';

/** 서류 상세 10-1의 조회: 서류 상세(B21)·지금 단계 서류 목록(B20)·기록(B3). */
export function useDocumentDetail(applicationId: string, requirementId: string) {
  const detailQuery = useQuery({
    queryKey: documentCheckKeys.detail(applicationId, requirementId),
    queryFn: () => getDocumentDetail(applicationId, requirementId),
  });
  const listQuery = useApplicationDocuments(applicationId);
  const applicationQuery = useQuery({
    queryKey: applicationKeys.detail(applicationId),
    queryFn: () => getHousingApplicationDetail(applicationId),
  });
  return { detailQuery, listQuery, applicationQuery };
}

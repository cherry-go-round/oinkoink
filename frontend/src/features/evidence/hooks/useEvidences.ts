import { useQuery } from '@tanstack/react-query';

import { getRequestState } from '@/api/queryState';

import { listEvidences } from '../api';
import { evidenceKeys } from '../queryKeys';
import type { EvidenceSubject } from '../types';

/**
 * 근거 대상의 근거 목록(A7·A8). 대상이 바뀌면 다시 부르고, 대상이 없으면 부르지 않는다.
 * 근거 시트와 원문 뷰어가 같은 키를 써서, 뷰어는 시트에서 받은 목록을 먼저 보인다.
 */
export function useEvidences(subject: EvidenceSubject | null) {
  const query = useQuery({
    queryKey: evidenceKeys.list(subject),
    queryFn: () => listEvidences(subject!),
    enabled: subject !== null,
  });
  return getRequestState(query);
}

import { useQuery } from '@tanstack/react-query';

import { getDocumentProgress } from '@/features/documentCheck/api';
import { documentCheckKeys } from '@/features/documentCheck/queryKeys';

import { getDocumentProgressSummary, type DocumentProgressSummary } from '../documentProgress';

/**
 * 신청 목록·상세의 「서류 준비 n / m」(B22, 명세 「신청 관리 호출 구성」).
 * 서류 체크 화면과 같은 키를 써서 체크(B16) 뒤 다시 받은 값이 목록·상세에도 보인다.
 * 서류 대상이 없거나 불러오지 못하면 null이라 그 자리를 숨긴다.
 */
export function useDocumentProgress(
  applicationId: string,
  isEnabled = true,
): DocumentProgressSummary | null {
  const query = useQuery({
    queryKey: documentCheckKeys.progress(applicationId),
    queryFn: () => getDocumentProgress(applicationId),
    enabled: isEnabled,
  });
  return isEnabled && query.data ? getDocumentProgressSummary(query.data) : null;
}

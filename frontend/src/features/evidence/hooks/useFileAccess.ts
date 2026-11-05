import { useQuery } from '@tanstack/react-query';

import { getRequestState } from '@/api/queryState';
import { getFileAccess } from '@/features/announcementDetail/api';

import { evidenceKeys } from '../queryKeys';

/**
 * 원문 파일 접근 정보(A9). 파일이 바뀌면 다시 부른다. 서명 URL이 만료되면 reload로 새로 받는다.
 * 새 서명 URL을 받으면 보던 PDF를 처음부터 다시 그리므로 앱 복귀 때는 다시 받지 않는다.
 * 다시 열 때 만료된 URL을 먼저 쓰지 않도록 화면을 닫으면 캐시를 바로 지운다.
 */
export function useFileAccess(fileId: string | null) {
  const query = useQuery({
    queryKey: evidenceKeys.fileAccess(fileId),
    queryFn: () => getFileAccess(fileId!),
    enabled: fileId !== null,
    refetchOnWindowFocus: false,
    gcTime: 0,
  });
  return getRequestState(query);
}

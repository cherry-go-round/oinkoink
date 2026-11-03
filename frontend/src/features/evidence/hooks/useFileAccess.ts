import { getFileAccess } from '@/features/announcementDetail/api';
import { useKeyedRequest } from '@/hooks/useKeyedRequest';

/** 원문 파일 접근 정보(A9). 파일이 바뀌면 다시 부른다. 서명 URL이 만료되면 reload로 새로 받는다. */
export function useFileAccess(fileId: string | null) {
  return useKeyedRequest(fileId, () => getFileAccess(fileId!));
}

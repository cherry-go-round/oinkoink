import { useKeyedRequest } from '@/hooks/useKeyedRequest';

import { getNoticeInfo } from '../api';

/** 공고 정보 탭의 공고 정보·원문·첨부. 사용자 판정과 무관해 공고가 바뀔 때만 다시 부른다. */
export function useNoticeInfo(noticeId: string) {
  return useKeyedRequest(noticeId, () => getNoticeInfo(noticeId));
}

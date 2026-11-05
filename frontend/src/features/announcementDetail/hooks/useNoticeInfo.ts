import { useQuery } from '@tanstack/react-query';

import { getRequestState } from '@/api/queryState';

import { getNoticeInfo } from '../api';
import { noticeDetailKeys } from '../queryKeys';

/** 공고 정보 탭의 공고 정보·원문·첨부. 사용자 판정과 무관해 공고가 바뀔 때만 다시 부른다. */
export function useNoticeInfo(noticeId: string) {
  const query = useQuery({
    queryKey: noticeDetailKeys.info(noticeId),
    queryFn: () => getNoticeInfo(noticeId),
  });
  return getRequestState(query);
}

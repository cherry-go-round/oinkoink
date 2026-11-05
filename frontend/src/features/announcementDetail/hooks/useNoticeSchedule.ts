import { useQuery } from '@tanstack/react-query';

import { getRequestState } from '@/api/queryState';

import { getNoticeSchedule } from '../api';
import { noticeDetailKeys } from '../queryKeys';

/** 일정·서류 탭. 판정 결과와 무관하고, 공고나 보는 신청 구분(trackId)이 바뀔 때만 다시 부른다. */
export function useNoticeSchedule(noticeId: string, trackId: string | null) {
  const query = useQuery({
    queryKey: noticeDetailKeys.schedule(noticeId, trackId),
    queryFn: () => getNoticeSchedule(noticeId, trackId),
  });
  return getRequestState(query);
}

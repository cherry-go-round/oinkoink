import { useKeyedRequest } from '@/hooks/useKeyedRequest';

import { getNoticeSchedule } from '../api';

/** 일정·서류 탭. 판정 결과와 무관하고, 공고나 보는 신청 구분(trackId)이 바뀔 때만 다시 부른다. */
export function useNoticeSchedule(noticeId: string, trackId: string | null) {
  return useKeyedRequest(`${noticeId}|${trackId ?? 'ALL'}`, () =>
    getNoticeSchedule(noticeId, trackId),
  );
}

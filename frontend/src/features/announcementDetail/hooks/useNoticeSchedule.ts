import { getNoticeSchedule } from '../api';
import { useKeyedRequest } from './useKeyedRequest';

/** 일정·서류 탭의 공고 일정·서류 미리보기. 사용자 판정과 무관해 공고가 바뀔 때만 다시 부른다. */
export function useNoticeSchedule(noticeId: string) {
  return useKeyedRequest(noticeId, () => getNoticeSchedule(noticeId));
}

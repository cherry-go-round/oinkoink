import { useQuery } from '@tanstack/react-query';

import { getAnnouncementSummary } from '../api';
import { noticeDetailKeys } from '../queryKeys';

/** 공고 요약(A14). 같은 공고를 이미 받았으면 캐시를 쓴다. */
export function useNoticeSummary(noticeId: string) {
  return useQuery({
    queryKey: noticeDetailKeys.summary(noticeId),
    queryFn: () => getAnnouncementSummary(noticeId),
  });
}

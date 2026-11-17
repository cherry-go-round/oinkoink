import { useQuery } from '@tanstack/react-query';

import { getRequestState } from '@/api/queryState';

import { listNoticeComplexes } from '../api';
import { noticeDetailKeys } from '../queryKeys';

/** 주택 탭 단지 위치(A28). 공고 단위라 신청 구분이 바뀌어도 다시 부르지 않는다. */
export function useNoticeComplexes(noticeId: string) {
  const query = useQuery({
    queryKey: noticeDetailKeys.complexes(noticeId),
    queryFn: () => listNoticeComplexes(noticeId),
  });
  return getRequestState(query);
}

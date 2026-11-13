import { useQuery } from '@tanstack/react-query';

import { searchApplicationNotices } from '../api';
import { applicationRecordKeys } from '../queryKeys';

/** 신청 기록 등록 ① 공고 검색. 검색어를 제출하기 전(null)에는 요청하지 않는다. */
export function useApplicationNoticeSearch(keyword: string | null) {
  return useQuery({
    queryKey: applicationRecordKeys.noticeSearch(keyword ?? ''),
    queryFn: () => searchApplicationNotices(keyword ?? ''),
    enabled: keyword !== null,
    retry: false,
  });
}

import { useQuery } from '@tanstack/react-query';

import { getNoticeFilterOptions } from '../api';
import { noticeKeys } from '../queryKeys';

/** 필터 시트 선택지(A12). 시트를 열 때 부르고, 다시 열면 이전 선택지를 먼저 보이며 새로 받는다. */
export function useNoticeFilterOptions() {
  return useQuery({
    queryKey: noticeKeys.filterOptions(),
    queryFn: getNoticeFilterOptions,
  });
}

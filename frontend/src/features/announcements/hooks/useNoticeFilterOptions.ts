import { useKeyedRequest } from '@/features/announcementDetail/hooks/useKeyedRequest';

import { getNoticeFilterOptions } from '../api';

/** 필터 시트 선택지(A12). 시트를 열 때 한 번 부른다. */
export function useNoticeFilterOptions() {
  return useKeyedRequest('filter-options', getNoticeFilterOptions);
}

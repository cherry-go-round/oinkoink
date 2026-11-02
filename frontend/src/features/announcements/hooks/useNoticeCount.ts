import { useKeyedRequest } from '@/features/announcementDetail/hooks/useKeyedRequest';

import { countNotices } from '../api';
import type { AnnouncementFilters, AnnouncementStatusTab } from '../types';

/** 필터 시트에서 고르는 중인 조건의 공고 수(A13). 고를 때마다 다시 부르고 마지막 조건의 결과만 쓴다. */
export function useNoticeCount(statusTab: AnnouncementStatusTab, filters: AnnouncementFilters) {
  return useKeyedRequest(JSON.stringify({ statusTab, filters }), () =>
    countNotices(statusTab, filters),
  );
}

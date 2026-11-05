// 공고 목록 서버 데이터의 react-query 키. 판정이 바뀌는 저장(프로필 저장 등) 뒤에는 noticeKeys.all로 무효화한다.

import type { AnnouncementFilters, AnnouncementStatusTab } from './types';

export const noticeKeys = {
  all: ['notices'] as const,
  /** A11 공고 목록(쪽 넘김) */
  list: (statusTab: AnnouncementStatusTab, filters: AnnouncementFilters) =>
    ['notices', 'list', statusTab, filters] as const,
  /** A13 필터 시트에서 고르는 중인 조건의 공고 수 */
  count: (statusTab: AnnouncementStatusTab, filters: AnnouncementFilters) =>
    ['notices', 'count', statusTab, filters] as const,
  /** A12 필터 선택지 */
  filterOptions: () => ['notices', 'filterOptions'] as const,
};

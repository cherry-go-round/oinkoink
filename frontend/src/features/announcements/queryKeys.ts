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
  /** A11 공고 검색(쪽 넘김). 검색어는 앞뒤 공백을 뺀 값 */
  search: (statusTab: AnnouncementStatusTab, keyword: string) =>
    ['notices', 'search', statusTab, keyword] as const,
  /** A13 검색 화면 상태 탭의 건수 */
  searchCount: (statusTab: AnnouncementStatusTab, keyword: string) =>
    ['notices', 'searchCount', statusTab, keyword] as const,
  /** A12 필터 선택지 */
  filterOptions: () => ['notices', 'filterOptions'] as const,
};

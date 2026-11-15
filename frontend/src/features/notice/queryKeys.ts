// 공고 목록 서버 데이터의 react-query 키. 판정이 바뀌는 저장(프로필 저장 등) 뒤에는 noticeKeys.all로 무효화한다.

import type { NoticeFilters, NoticeStatusTab } from './types';

export const noticeKeys = {
  all: ['notices'] as const,
  /** A11 공고 목록 전체(스크랩을 바꾸면 모든 조건의 카드를 고친다) */
  lists: ['notices', 'list'] as const,
  /** A11 공고 목록(쪽 넘김) */
  list: (statusTab: NoticeStatusTab, filters: NoticeFilters) =>
    ['notices', 'list', statusTab, filters] as const,
  /** 스크랩한 공고만 전체(스크랩을 바꾸면 모든 조건의 목록을 다시 받는다) */
  bookmarkLists: ['notices', 'bookmarkList'] as const,
  /** 스크랩한 공고만(쪽 넘김). 조건은 A11과 같다 */
  bookmarkList: (statusTab: NoticeStatusTab, filters: NoticeFilters) =>
    ['notices', 'bookmarkList', statusTab, filters] as const,
  /** A13 필터 시트에서 고르는 중인 조건의 공고 수 */
  count: (statusTab: NoticeStatusTab, filters: NoticeFilters) =>
    ['notices', 'count', statusTab, filters] as const,
  /** A11 공고 검색 전체 */
  searches: ['notices', 'search'] as const,
  /** A11 공고 검색(쪽 넘김). 검색어는 앞뒤 공백을 뺀 값 */
  search: (statusTab: NoticeStatusTab, keyword: string) =>
    ['notices', 'search', statusTab, keyword] as const,
  /** A13 검색 화면 상태 탭의 건수 */
  searchCount: (statusTab: NoticeStatusTab, keyword: string) =>
    ['notices', 'searchCount', statusTab, keyword] as const,
};

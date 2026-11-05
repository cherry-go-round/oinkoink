// 신청 기록 등록 서버 데이터의 react-query 키.

export const applicationRecordKeys = {
  all: ['applicationRecord'] as const,
  /** B8 공고 검색 */
  noticeSearch: (keyword: string) => ['applicationRecord', 'noticeSearch', keyword] as const,
  /** B9 입력 정보 */
  form: (noticeId: string) => ['applicationRecord', 'form', noticeId] as const,
  /** B2 진행 중 기록 */
  activeRecords: () => ['applicationRecord', 'activeRecords'] as const,
};

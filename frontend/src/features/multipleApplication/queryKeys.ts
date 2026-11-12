// 중복신청 안내의 react-query 키.

export const multipleApplicationKeys = {
  /**
   * B15 카드 안내. 신청 관리 키(`['application']`) 아래에 둬서 상태 변경·제출 기록·삭제가
   * `applicationKeys.all`을 무효화할 때 함께 다시 부른다.
   */
  applications: () => ['application', 'multiple-application-notices'] as const,
  /** B14 공고 상세 안내. 공고마다 따로 둔다 */
  notice: (noticeId: string) => ['multipleApplication', 'notice', noticeId] as const,
};

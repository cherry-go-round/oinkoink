// 서류 체크 서버 데이터의 react-query 키.

export const documentCheckKeys = {
  all: ['documentCheck'] as const,
  /** B20 서류 목록 */
  list: (applicationId: string) => ['documentCheck', 'list', applicationId] as const,
  /** B22 진행률·제출 마감 */
  progress: (applicationId: string) => ['documentCheck', 'progress', applicationId] as const,
  /** B21 서류 상세 */
  detail: (applicationId: string, requirementId: string) =>
    ['documentCheck', 'detail', applicationId, requirementId] as const,
};

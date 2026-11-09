// 서류 체크 서버 데이터의 react-query 키.

export const documentCheckKeys = {
  all: ['documentCheck'] as const,
  /** B20 서류 목록. 「공고 전체 서류 보기」 여부마다 따로 둔다 */
  list: (applicationId: string, includeNotRequired: boolean) =>
    ['documentCheck', 'list', applicationId, includeNotRequired] as const,
  /** B22 진행률·제출 마감 */
  progress: (applicationId: string) => ['documentCheck', 'progress', applicationId] as const,
};

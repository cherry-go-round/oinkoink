// 서류 체크 서버 데이터의 react-query 키.

import type { DocumentStage } from './types';

export const documentCheckKeys = {
  all: ['documentCheck'] as const,
  /** B20 지금 단계 서류 목록 */
  list: (applicationId: string) => ['documentCheck', 'list', applicationId] as const,
  /** B20 다음 단계 미리 보기(10-3) */
  preview: (applicationId: string, stage: DocumentStage) =>
    ['documentCheck', 'preview', applicationId, stage] as const,
  /** B22 진행률·제출 마감 */
  progress: (applicationId: string) => ['documentCheck', 'progress', applicationId] as const,
  /** B21 서류 상세 */
  detail: (applicationId: string, requirementId: string) =>
    ['documentCheck', 'detail', applicationId, requirementId] as const,
};

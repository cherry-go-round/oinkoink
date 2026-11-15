// 신청 관리 서버 데이터의 react-query 키.

import type { ApplicationScope } from './types';

export const applicationKeys = {
  all: ['application'] as const,
  /** B2 내 신청 목록. 탭(scope)마다 따로 둔다 */
  list: (scope: ApplicationScope) => ['application', 'list', scope] as const,
  /** B3 신청 상세 */
  detail: (applicationId: string) => ['application', 'detail', applicationId] as const,
  /** B17 다음 할 일 */
  nextTasks: (applicationId: string) => ['application', 'next-tasks', applicationId] as const,
  /** 물색형 할 일 체크. 서버가 아니라 기기 저장소에서 읽는다(-804) */
  taskChecklist: (applicationId: string) =>
    ['application', 'task-checklist', applicationId] as const,
};

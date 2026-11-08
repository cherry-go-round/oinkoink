// 신청 관리 서버 데이터의 react-query 키.

import type { ApplicationScope } from './types';

export const applicationKeys = {
  all: ['application'] as const,
  /** B2 내 신청 목록. 탭(scope)마다 따로 둔다 */
  list: (scope: ApplicationScope) => ['application', 'list', scope] as const,
};

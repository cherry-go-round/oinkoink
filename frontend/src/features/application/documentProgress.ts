// 신청 목록·상세의 「서류 준비 n / m」(B22, 명세 「신청 관리 호출 구성」, -621).

import type { DocumentProgressResponse } from '@/features/documentCheck/types';

export interface DocumentProgressSummary {
  prepared: number;
  total: number;
}

/** B22 응답 → 「서류 준비 n / m」. 지금 단계 대상이 있을 때(`READY`)만 보이고, 그 밖에는 null. */
export function getDocumentProgressSummary(
  response: DocumentProgressResponse,
): DocumentProgressSummary | null {
  if (response.progress !== 'READY' || response.total === 0) {
    return null;
  }
  return { prepared: response.prepared, total: response.total };
}

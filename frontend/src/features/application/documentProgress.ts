// 신청 목록·상세의 「서류 준비 n / m」(B22, 명세 「신청 관리 호출 구성」, -621).

import { DOCUMENT_STAGE_LABELS } from '@/features/documentCheck/labels';
import type { DocumentProgressResponse, DocumentStage } from '@/features/documentCheck/types';

export interface DocumentProgressSummary {
  /** 신청 상태로 정한 지금 서류 단계(B22 `stage`) */
  stage: DocumentStage;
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
  return { stage: response.stage, prepared: response.prepared, total: response.total };
}

/**
 * 신청 상세 다음 할 일 카드의 서류 체크 입구 글자(-650).
 * 서류 제출 단계는 지금처럼 「서류 준비 n / m」, 그 밖의 단계는 단계를 붙여 「계약 서류 준비 n / m」.
 */
export function getDocumentEntryLabel(
  summary: DocumentProgressSummary,
  isSubmitStage: boolean,
): string {
  const count = `${summary.prepared} / ${summary.total}`;
  return isSubmitStage
    ? `서류 준비 ${count}`
    : `${DOCUMENT_STAGE_LABELS[summary.stage]} 서류 준비 ${count}`;
}

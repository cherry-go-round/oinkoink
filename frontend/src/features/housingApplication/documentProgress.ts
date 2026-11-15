// 신청 목록·상세의 「서류 준비 n / m」(B22, 명세 「신청 관리 호출 구성」, -621).

import { DOCUMENT_STAGE_LABELS } from '@/features/documentCheck/labels';
import type { DocumentProgressResponse, DocumentStage } from '@/features/documentCheck/types';

export interface DocumentProgressSummary {
  /** 신청 상태로 정한 지금 서류 단계(B22 `stage`) */
  stage: DocumentStage;
  prepared: number;
  /** 세는 대상 수. 해당자 서류만 있는 단계면 0이다(-649) */
  total: number;
  /** 지금 단계의 해당자 서류 수 */
  conditionalCount: number;
}

/** B22 응답 → 서류 준비 요약. 지금 단계에 서류가 있을 때(`READY`)만 보이고, 그 밖에는 null. */
export function getDocumentProgressSummary(
  response: DocumentProgressResponse,
): DocumentProgressSummary | null {
  if (response.progress !== 'READY') {
    return null;
  }
  return {
    stage: response.stage,
    prepared: response.prepared,
    total: response.total,
    conditionalCount: response.conditionalCount,
  };
}

/**
 * 서류 준비 글자. 세는 대상이 있으면 「준비한 서류 n/m」, 해당자 서류만 있으면 「해당 시 제출 서류 n개」(-649, 11/15 문구).
 */
export function getDocumentCountText(summary: DocumentProgressSummary): string {
  return summary.total > 0
    ? `준비한 서류 ${summary.prepared}/${summary.total}`
    : `해당 시 제출 서류 ${summary.conditionalCount}개`;
}

/**
 * 신청 상세 다음 할 일 카드의 서류 체크 입구 글자(-650).
 * 서류 제출 단계는 「준비한 서류 n/m」, 그 밖의 단계는 단계를 붙여 「준비한 계약 서류 n/m」.
 * 해당자 서류만 있으면 「해당 시 제출 서류 n개」, 그 밖의 단계는 「계약 · 해당 시 제출 서류 n개」(-649).
 */
export function getDocumentEntryLabel(
  summary: DocumentProgressSummary,
  isSubmitStage: boolean,
): string {
  const text = getDocumentCountText(summary);
  if (isSubmitStage) {
    return text;
  }
  const stage = DOCUMENT_STAGE_LABELS[summary.stage];
  return summary.total > 0
    ? `준비한 ${stage} 서류 ${summary.prepared}/${summary.total}`
    : `${stage} · ${text}`;
}

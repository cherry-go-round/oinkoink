// 서류 체크 화면 문구. 다른 기능(신청 상세의 서류 체크 입구, -650)도 가져다 쓴다(기능 간 import 규칙 -458).

import type { DocumentStage } from './types';

/** 서류 단계 이름. 미리 보기 머리(「다음 단계 서류 미리 보기 · 계약」, -212)와 신청 상세 입구(「계약 서류 준비 n / m」, -650)에 쓴다. */
export const DOCUMENT_STAGE_LABELS: Record<DocumentStage, string> = {
  APPLY: '신청',
  REVIEW: '심사',
  CONTRACT: '계약',
  AFTER_HOUSING: '입주 후',
};

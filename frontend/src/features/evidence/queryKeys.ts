// 근거·원문 서버 데이터의 react-query 키. 근거 시트와 원문 뷰어가 같은 키를 써서 받은 근거 목록을 함께 쓴다.

import type { EvidenceSubject } from './types';

export const evidenceKeys = {
  all: ['evidence'] as const,
  /** A7·A8 근거 목록. 제목 등 화면용 값은 키에 넣지 않는다. */
  list: (subject: EvidenceSubject | null) =>
    [
      'evidence',
      'list',
      subject?.subjectType ?? null,
      subject?.subjectId ?? null,
      subject?.assessmentId ?? null,
      subject?.noticeId ?? null,
    ] as const,
  /** A9 원문 파일 접근 정보 */
  fileAccess: (fileId: string | null) => ['evidence', 'fileAccess', fileId] as const,
};

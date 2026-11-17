import { useCallback } from 'react';

import { useEvidenceOpener } from '@/features/evidence/hooks/useEvidenceOpener';
import type { EvidenceSubject, EvidenceTarget } from '@/features/evidence/types';

/**
 * 공고 상세의 「공고문에서 확인하기 ›」. 근거 시트 없이 공고문을 바로 열고, 관련 내용이 없으면 공고문을 처음부터 연다(-813).
 * 앱에서 못 여는 파일(엑셀·HWP)의 근거만 근거 시트를 띄운다. sheet를 화면 맨 아래에 그린다.
 *
 * @param assessmentId 지금 보는 신청 구분의 판정 id(판정 근거 A7)
 */
export function useNoticeEvidenceSheet(noticeId: string, assessmentId: string | null) {
  const { openEvidence, sheet } = useEvidenceOpener();

  // 신청 구분·선정 방식 근거는 공고 근거(A8, noticeId), 그 밖에는 보는 신청 구분의 판정 근거(A7, assessmentId).
  const openTargetEvidence = useCallback(
    (target: EvidenceTarget) => {
      const isNoticeEvidence =
        target.subjectType === 'TRACK' || target.subjectType === 'SELECTION_METHOD';
      void openEvidence(
        {
          ...target,
          assessmentId: isNoticeEvidence ? null : assessmentId,
          noticeId: isNoticeEvidence ? noticeId : null,
        },
        noticeId,
      );
    },
    [openEvidence, assessmentId, noticeId],
  );

  const openEvidenceSubject = useCallback(
    (subject: EvidenceSubject) => {
      void openEvidence(subject, noticeId);
    },
    [openEvidence, noticeId],
  );

  return { openTargetEvidence, openEvidenceSubject, sheet };
}

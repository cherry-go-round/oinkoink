import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';

import { EvidenceSheet } from '@/features/evidence/components/EvidenceSheet';
import { getDocumentRouteParams } from '@/features/evidence/routeParams';
import type { EvidenceItem, EvidenceSubject, EvidenceTarget } from '@/features/evidence/types';

/**
 * 공고 상세의 근거 시트. 원문 뷰어로 갔다가 돌아오면 보던 시트를 다시 연다.
 * RN Modal은 다음 화면 위에 남으므로 뷰어로 가기 전에 숨긴다. sheet를 화면 맨 아래에 그린다.
 *
 * @param assessmentId 지금 보는 신청 구분의 판정 id(판정 근거 A7)
 * @param onNoticeOpen 시트의 「공고 원문」. 공고 요약이 없으면 undefined
 */
export function useNoticeEvidenceSheet(
  noticeId: string,
  assessmentId: string | null,
  onNoticeOpen: (() => void) | undefined,
) {
  const [evidenceSubject, setEvidenceSubject] = useState<EvidenceSubject | null>(null);
  const [isEvidenceSheetHidden, setIsEvidenceSheetHidden] = useState(false);

  useFocusEffect(
    useCallback(() => {
      setIsEvidenceSheetHidden(false);
    }, []),
  );

  // 신청 구분·선정 방식 근거는 공고 근거(A8, noticeId), 그 밖에는 보는 신청 구분의 판정 근거(A7, assessmentId).
  function openTargetEvidence(target: EvidenceTarget) {
    const isNoticeEvidence =
      target.subjectType === 'TRACK' || target.subjectType === 'SELECTION_METHOD';
    setEvidenceSubject({
      ...target,
      assessmentId: isNoticeEvidence ? null : assessmentId,
      noticeId: isNoticeEvidence ? noticeId : null,
    });
  }

  function handleEvidenceDocumentOpen(subject: EvidenceSubject, item: EvidenceItem) {
    setIsEvidenceSheetHidden(true);
    router.push({
      pathname: '/documents/[documentId]',
      params: { ...getDocumentRouteParams(subject, item) },
    });
  }

  function handleEvidenceNoticeOpen() {
    setEvidenceSubject(null);
    onNoticeOpen?.();
  }

  const sheet =
    evidenceSubject && !isEvidenceSheetHidden ? (
      <EvidenceSheet
        // 대상이 바뀌면 고른 근거를 버리고 새로 시작한다.
        key={[
          evidenceSubject.subjectType,
          evidenceSubject.subjectId,
          evidenceSubject.assessmentId,
        ].join('|')}
        subject={evidenceSubject}
        onOpenDocument={(item) => handleEvidenceDocumentOpen(evidenceSubject, item)}
        onNoticeOpen={onNoticeOpen ? handleEvidenceNoticeOpen : undefined}
        onClose={() => setEvidenceSubject(null)}
      />
    ) : null;

  return { openTargetEvidence, openEvidenceSubject: setEvidenceSubject, sheet };
}

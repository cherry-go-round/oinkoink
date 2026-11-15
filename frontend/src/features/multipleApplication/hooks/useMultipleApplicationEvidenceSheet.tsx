// 중복신청 안내의 「공고문 안내 보기 ›」. 근거는 지금 보는 공고가 아니라 조항이 있는 공고(sourceNoticeId)의 A8이다.

import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState, type ReactNode } from 'react';

import { EvidenceSheet } from '@/features/evidence/components/EvidenceSheet';
import { getDocumentRouteParams } from '@/features/evidence/routeParams';
import type { EvidenceItem, EvidenceSubject } from '@/features/evidence/types';

import type { MultipleApplicationNotice, MultipleApplicationNoticeLine } from '../types';

/** 안내 한 건의 근거 대상(A8 DUPLICATE_RESTRICTION, subjectId = restrictionId). 줄과 원본 안내 모두 받는다. */
export function getEvidenceSubject(
  line: Pick<
    MultipleApplicationNoticeLine | MultipleApplicationNotice,
    'restrictionId' | 'sourceNoticeId'
  >,
): EvidenceSubject {
  return {
    subjectType: 'DUPLICATE_RESTRICTION',
    subjectId: line.restrictionId,
    title: '다른 공고 신청 제한',
    result: null,
    assessmentId: null,
    noticeId: line.sourceNoticeId,
  };
}

/**
 * 근거 시트를 따로 갖지 않은 화면(홈·07·07-6)용. 원문 뷰어로 갔다 돌아오면 시트를 다시 보인다(서류 체크와 같다).
 * sheet를 화면 맨 아래에 그린다.
 */
export function useMultipleApplicationEvidenceSheet(): {
  openEvidence: (line: MultipleApplicationNoticeLine) => void;
  /** 신청 관리 안내 시트의 「확인한 공고문 ›」(-795). 원본 안내로 연다 */
  openEvidenceFor: (notice: MultipleApplicationNotice) => void;
  sheet: ReactNode;
} {
  const [subject, setSubject] = useState<EvidenceSubject | null>(null);
  const [isHidden, setIsHidden] = useState(false);

  useFocusEffect(
    useCallback(() => {
      setIsHidden(false);
    }, []),
  );

  const openEvidence = useCallback((line: MultipleApplicationNoticeLine) => {
    setSubject(getEvidenceSubject(line));
  }, []);
  const openEvidenceFor = useCallback((notice: MultipleApplicationNotice) => {
    setSubject(getEvidenceSubject(notice));
  }, []);

  function handleDocumentOpen(target: EvidenceSubject, item: EvidenceItem) {
    setIsHidden(true);
    router.push({
      pathname: '/documents/[documentId]',
      params: { ...getDocumentRouteParams(target, item) },
    });
  }

  const sheet =
    subject && !isHidden ? (
      <EvidenceSheet
        key={subject.subjectId}
        subject={subject}
        onOpenDocument={(item) => handleDocumentOpen(subject, item)}
        onClose={() => setSubject(null)}
      />
    ) : null;

  return { openEvidence, openEvidenceFor, sheet };
}

/** 상태 등록·결과 등록: 그 기록의 07-6으로 간다(07-6의 상태 수정 카드에서 바꾼다). */
export function openApplicationDetail(line: MultipleApplicationNoticeLine) {
  router.push({
    pathname: '/applications/[applicationId]',
    params: { applicationId: line.applicationId },
  });
}

// 중복신청 안내의 「공고문에서 확인하기 ›」. 근거는 지금 보는 공고가 아니라 조항이 있는 공고(sourceNoticeId)의 A8이다.

import { router } from 'expo-router';
import { useCallback, type ReactNode } from 'react';

import { useEvidenceOpener } from '@/features/evidence/hooks/useEvidenceOpener';
import type { EvidenceSubject } from '@/features/evidence/types';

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
    title: '다른 공고 신청 안내',
    result: null,
    assessmentId: null,
    noticeId: line.sourceNoticeId,
  };
}

/**
 * 근거를 따로 열지 않는 화면(홈·07·07-6)용. 공고문을 바로 열고, 앱에서 못 여는 파일만 근거 시트를 띄운다(-813).
 * sheet를 화면 맨 아래에 그린다.
 */
export function useMultipleApplicationEvidenceSheet(): {
  openEvidence: (line: MultipleApplicationNoticeLine) => void;
  /** 신청 관리 안내 시트의 「공고문에서 확인하기 ›」(-795). 원본 안내로 연다 */
  openDocumentFor: (notice: MultipleApplicationNotice) => Promise<void>;
  sheet: ReactNode;
} {
  const { openEvidence: openSubject, sheet } = useEvidenceOpener();

  const openEvidence = useCallback(
    (line: MultipleApplicationNoticeLine) => {
      void openSubject(getEvidenceSubject(line));
    },
    [openSubject],
  );
  const openDocumentFor = useCallback(
    (notice: MultipleApplicationNotice) => openSubject(getEvidenceSubject(notice)),
    [openSubject],
  );

  return { openEvidence, openDocumentFor, sheet };
}

/**
 * 상태 등록·결과 등록: 신청 관리 진행 중 탭으로 가서 그 기록 카드의 「수정」에서 바꾼다.
 * 신청 상세(07-6)는 -821에서 없앴다. 공고 상세 기록 칩(-803)이 생기면 그쪽으로 바꿀 수 있다.
 */
export function openApplicationStatusEdit() {
  router.navigate({ pathname: '/applications', params: { tab: 'ACTIVE' } });
}

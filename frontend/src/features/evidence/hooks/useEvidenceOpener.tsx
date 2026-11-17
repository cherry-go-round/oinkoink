// 「공고문에서 확인하기 ›」를 누르면 근거 시트를 거치지 않고 공고문을 바로 연다(-813).
// 기준 시안: Figma 05-1 「EVD 공고 상세 · 공고문(근거) 확인 · 확정 (11/15 새 버전)」(`2734:19618`).

import { useQueryClient } from '@tanstack/react-query';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useRef, useState, type ReactNode } from 'react';

import { getNoticeSummary } from '@/features/noticeDetail/api';
import { noticeDetailKeys } from '@/features/noticeDetail/queryKeys';

import { listEvidences } from '../api';
import { EvidenceSheet } from '../components/EvidenceSheet';
import { canOpenInViewer } from '../location';
import { evidenceKeys } from '../queryKeys';
import { getDocumentRouteParams, getSubjectDocumentRouteParams } from '../routeParams';
import type { EvidenceItem, EvidenceSubject } from '../types';

/**
 * 근거 목록으로 어디를 열지 정한다.
 * - viewer: 공고문(PDF)에서 그 위치로 연다
 * - notice: 관련 내용이 없거나 받지 못했다 → 공고문을 처음부터 연다
 * - sheet: 엑셀·HWP처럼 앱에서 못 여는 파일의 근거만 있다 → 근거 시트(다운로드)
 */
export type EvidenceOpenPlan =
  { kind: 'viewer'; item: EvidenceItem } | { kind: 'notice' } | { kind: 'sheet' };

export function getEvidenceOpenPlan(items: readonly EvidenceItem[] | null): EvidenceOpenPlan {
  if (items === null || items.length === 0) {
    return { kind: 'notice' };
  }
  const viewableItem = items.find(canOpenInViewer);
  return viewableItem ? { kind: 'viewer', item: viewableItem } : { kind: 'sheet' };
}

/**
 * 근거를 여는 훅. 근거 시트가 필요한 경우(앱에서 못 여는 파일, 또는 공고문 파일도 없는 공고)에만 `sheet`를 그린다.
 * 시트에서 공고문으로 갔다 오면 시트를 다시 보인다. sheet를 화면 맨 아래에 그린다.
 */
export function useEvidenceOpener(): {
  /** noticeId는 관련 내용이 없을 때 공고문 파일(A14 `noticeFileId`)을 찾는 데 쓴다. 없으면 대상의 noticeId */
  openEvidence: (subject: EvidenceSubject, noticeId?: string | null) => Promise<void>;
  sheet: ReactNode;
} {
  const queryClient = useQueryClient();
  const [sheetSubject, setSheetSubject] = useState<EvidenceSubject | null>(null);
  const [isSheetHidden, setIsSheetHidden] = useState(false);
  // 근거를 받는 동안 다시 눌러 화면이 두 번 열리지 않게 한다.
  const isOpeningRef = useRef(false);

  useFocusEffect(
    useCallback(() => {
      setIsSheetHidden(false);
    }, []),
  );

  const openNoticeFromStart = useCallback(
    async (subject: EvidenceSubject, noticeId: string | null): Promise<boolean> => {
      if (noticeId === null) {
        return false;
      }
      try {
        const summary = await queryClient.fetchQuery({
          queryKey: noticeDetailKeys.summary(noticeId),
          queryFn: () => getNoticeSummary(noticeId),
        });
        if (!summary.noticeFileId) {
          return false;
        }
        router.push({
          pathname: '/documents/[documentId]',
          params: { ...getSubjectDocumentRouteParams(subject, summary.noticeFileId) },
        });
        return true;
      } catch {
        return false;
      }
    },
    [queryClient],
  );

  const openEvidence = useCallback(
    async (subject: EvidenceSubject, noticeId?: string | null) => {
      if (isOpeningRef.current) {
        return;
      }
      isOpeningRef.current = true;
      try {
        let items: EvidenceItem[] | null = null;
        try {
          const list = await queryClient.fetchQuery({
            queryKey: evidenceKeys.list(subject),
            queryFn: () => listEvidences(subject),
          });
          items = list.items;
        } catch {
          // 받지 못하면 관련 내용이 없을 때처럼 공고문을 처음부터 연다.
        }
        const plan = getEvidenceOpenPlan(items);
        if (plan.kind === 'viewer') {
          router.push({
            pathname: '/documents/[documentId]',
            params: { ...getDocumentRouteParams(subject, plan.item) },
          });
          return;
        }
        if (plan.kind === 'notice') {
          const isOpened = await openNoticeFromStart(subject, noticeId ?? subject.noticeId);
          if (isOpened) {
            return;
          }
        }
        // 앱에서 못 여는 파일의 근거, 또는 공고문 파일이 없는 공고는 근거 시트로 보인다.
        setSheetSubject(subject);
      } finally {
        isOpeningRef.current = false;
      }
    },
    [queryClient, openNoticeFromStart],
  );

  function handleDocumentOpen(subject: EvidenceSubject, item: EvidenceItem) {
    // RN Modal은 다음 화면 위에 남으므로 공고문으로 가기 전에 숨긴다.
    setIsSheetHidden(true);
    router.push({
      pathname: '/documents/[documentId]',
      params: { ...getDocumentRouteParams(subject, item) },
    });
  }

  const sheet =
    sheetSubject && !isSheetHidden ? (
      <EvidenceSheet
        // 대상이 바뀌면 고른 근거를 버리고 새로 시작한다.
        key={[sheetSubject.subjectType, sheetSubject.subjectId, sheetSubject.assessmentId].join(
          '|',
        )}
        subject={sheetSubject}
        onOpenDocument={(item) => handleDocumentOpen(sheetSubject, item)}
        onClose={() => setSheetSubject(null)}
      />
    ) : null;

  return { openEvidence, sheet };
}

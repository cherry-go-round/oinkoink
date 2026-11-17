import { useState } from 'react';

import { MultipleApplicationNoticeSheet } from '@/features/multipleApplication/components/MultipleApplicationNoticeSheet';
import { NoticeMultipleApplicationSection } from '@/features/multipleApplication/components/NoticeMultipleApplicationSection';
import type { NoticeBar } from '@/features/multipleApplication/cardBar';
import { getEvidenceSubject } from '@/features/multipleApplication/hooks/useMultipleApplicationEvidenceSheet';
import { useNoticeBars } from '@/features/multipleApplication/hooks/useMultipleApplicationNotices';
import type { EvidenceSubject } from '@/features/evidence/types';

/**
 * 공고 상세의 중복신청 안내(B14, DUP-01). 요청은 화면이 처음 그려질 때 시작하고,
 * section을 「내 분석」 영역의 순위·가점 아래에 그린다. 판정 결과·신청 버튼은 바꾸지 않는다.
 * 줄은 신청 관리 카드와 같은 빨간 줄이고, 누르면 같은 안내 시트를 이 공고 기준 문장으로 연다(-846). sheet를 화면 맨 아래에 그린다.
 *
 * @param onEvidenceSubjectOpen 시트의 「공고문에서 확인하기 ›」로 근거를 공고 상세의 근거 시트로 연다
 */
export function useNoticeMultipleApplication(
  noticeId: string,
  onEvidenceSubjectOpen: (subject: EvidenceSubject) => void,
) {
  const bars = useNoticeBars(noticeId);
  const [sheetBar, setSheetBar] = useState<NoticeBar | null>(null);

  const section = <NoticeMultipleApplicationSection bars={bars} onBarPress={setSheetBar} />;

  const sheet =
    sheetBar !== null ? (
      <MultipleApplicationNoticeSheet
        bar={sheetBar}
        status={undefined}
        place="notice"
        onSourcePress={(bar) => {
          setSheetBar(null);
          onEvidenceSubjectOpen(getEvidenceSubject(bar.notice));
        }}
        onClose={() => setSheetBar(null)}
      />
    ) : null;

  return { section, sheet };
}

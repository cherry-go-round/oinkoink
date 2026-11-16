import { NoticeMultipleApplicationSection } from '@/features/multipleApplication/components/NoticeMultipleApplicationSection';
import {
  getEvidenceSubject,
  openApplicationStatusEdit,
} from '@/features/multipleApplication/hooks/useMultipleApplicationEvidenceSheet';
import { useNoticeLines } from '@/features/multipleApplication/hooks/useMultipleApplicationNotices';
import type { EvidenceSubject } from '@/features/evidence/types';

/**
 * 공고 상세의 중복신청 안내(B14, DUP-01). 요청은 화면이 처음 그려질 때 시작하고,
 * section을 「내 분석」 영역의 순위·가점 아래에 그린다. 판정 결과·신청 버튼은 바꾸지 않는다.
 *
 * @param onEvidenceSubjectOpen 안내 줄의 근거를 공고 상세의 근거 시트로 연다
 */
export function useNoticeMultipleApplication(
  noticeId: string,
  onEvidenceSubjectOpen: (subject: EvidenceSubject) => void,
) {
  const lines = useNoticeLines(noticeId);

  const section = (
    <NoticeMultipleApplicationSection
      lines={lines}
      onEvidencePress={(line) => onEvidenceSubjectOpen(getEvidenceSubject(line))}
      onActionPress={openApplicationStatusEdit}
    />
  );

  return { section };
}

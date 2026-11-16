import { useHousingApplications } from '@/features/housingApplication/hooks/useHousingApplications';

import { getNoticeRecordChip, type NoticeRecordChip } from '../recordChip';

/**
 * 공고 상세 신청 기록 칩에 쓸 이 공고의 기록(B2 진행 중·종료). 신청 관리 목록과 같은 캐시라
 * 진행 단계 저장·기록 등록 뒤 새로 받은 값이 그대로 반영된다.
 * 둘 다 받기 전이거나 하나라도 실패하면 null이라 칩을 숨긴다 — 기록이 있는데 「+ 신청 기록」을 보이지 않게.
 */
export function useNoticeRecordChip(noticeId: string): NoticeRecordChip | null {
  const activeQuery = useHousingApplications('ACTIVE');
  const closedQuery = useHousingApplications('CLOSED');
  if (activeQuery.data === undefined || closedQuery.data === undefined) {
    return null;
  }
  return getNoticeRecordChip(noticeId, activeQuery.data, closedQuery.data);
}

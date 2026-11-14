import { useQuery } from '@tanstack/react-query';

import { listActiveRecords } from '@/features/housingApplicationForm/api';
import { applicationRecordKeys } from '@/features/housingApplicationForm/queryKeys';

/**
 * 이 공고에 내 진행 중 신청 기록(B2 `scope=ACTIVE`)이 있는지.
 * 있으면 「이 주택으로 정하기」를 숨긴다(11/14 확정 메모). 이미 신청한 공고라 정할 일이 없고, 찜과 비교는 그대로 둔다.
 * 아직 받지 못했거나 실패했으면 `false`라 입구를 숨기지 않는다 — 눌러도 F4가 끝까지 가므로 막는 쪽이 더 나쁘다.
 */
export function useHasApplicationRecord(noticeId: string): boolean {
  const { data } = useQuery({
    queryKey: applicationRecordKeys.activeRecords(),
    queryFn: listActiveRecords,
  });
  return (data ?? []).some((record) => record.noticeId === noticeId);
}

import { useQuery } from '@tanstack/react-query';

import { getRequestState } from '@/api/queryState';

import { listDepositConversions } from '../api';
import type { RecruitUnitDetail } from '../types';
import { noticeDetailKeys } from '../queryKeys';

/**
 * 주택 상세의 보증금 전환(A18). 전환 가능한 행이 있을 때만, 임대 조건 표와 따로 부른다(실패해도 표는 보인다).
 * 주택 상세를 받기 전(detail null)에는 부르지 않는다.
 */
export function useDepositConversions(
  noticeId: string,
  recruitUnitId: string,
  trackId: string | null,
  detail: RecruitUnitDetail | null,
) {
  const rows = detail?.rentConditions.rows ?? [];
  const query = useQuery({
    queryKey: noticeDetailKeys.conversions(noticeId, recruitUnitId, trackId),
    queryFn: () => listDepositConversions(noticeId, rows),
    enabled: rows.some((row) => row.conversionAvailable),
  });
  return getRequestState(query);
}

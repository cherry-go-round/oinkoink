import { keepPreviousData, useQuery } from '@tanstack/react-query';

import { countNotices } from '../api';
import { noticeKeys } from '../queryKeys';
import type { NoticeFilters, NoticeStatusTab } from '../types';

/**
 * 필터 시트에서 고르는 중인 조건의 공고 수(A13). 고를 때마다 키가 바뀌어 다시 부르고 마지막 조건의 결과만 쓴다.
 * 다시 세는 동안에는 이전 숫자를 그대로 보인다(-708). 처음 받기 전·실패면 data가 null이다(시트는 「공고 보기」로 보인다).
 * 「스크랩만 보기」가 켜져 있으면 끈다(-797). A13은 전체 공고를 세어 스크랩 목록과 숫자가 맞지 않는다.
 */
export function useNoticeCount(
  statusTab: NoticeStatusTab,
  filters: NoticeFilters,
  isEnabled = true,
): { data: number | null } {
  const query = useQuery({
    queryKey: noticeKeys.count(statusTab, filters),
    queryFn: () => countNotices(statusTab, filters),
    placeholderData: keepPreviousData,
    enabled: isEnabled,
  });
  return { data: isEnabled ? (query.data ?? null) : null };
}

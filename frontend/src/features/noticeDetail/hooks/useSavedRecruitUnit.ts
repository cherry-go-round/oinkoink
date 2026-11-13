import { useQuery } from '@tanstack/react-query';

import { listHouseLikes } from '@/features/houseLike/api';
import { houseLikeKeys } from '@/features/houseLike/queryKeys';

/**
 * 이 공고에 저장한 주택의 모집단위(F1 `saved: true`인 찜, -594). 주택 탭에서 그 단지 카드를 맨 위·띠로 보인다.
 * 하트·입구 줄과 같은 키라 찜 목록을 한 번만 받는다. 없거나 받지 못했으면 null.
 */
export function useSavedRecruitUnit(noticeId: string, trackId: string | null): string | null {
  const query = useQuery({
    queryKey: houseLikeKeys.list(noticeId, trackId),
    queryFn: () => listHouseLikes(noticeId, trackId),
  });
  return query.data?.likes.find((like) => like.saved)?.recruitUnitId ?? null;
}

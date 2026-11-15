import { useQuery } from '@tanstack/react-query';

import { listHouseLikes } from '@/features/houseLike/api';
import { houseLikeKeys } from '@/features/houseLike/queryKeys';
import type { HouseLike } from '@/features/houseLike/types';
import { useNoticeSummary } from '@/features/noticeDetail/hooks/useNoticeSummary';
import type { NoticeReceipt } from '@/features/notice/types';

export interface SavedHouseCardDetail {
  /** 신청할 주택의 찜(단지명·금액). 못 받았거나 찜 목록에 없으면 null */
  like: HouseLike | null;
  /** 공고 접수 일정(A14). 못 받았으면 null */
  receipt: NoticeReceipt | null;
  applyUrl: string | null;
}

/**
 * 「신청 전」 카드 하나에 필요한 값을 F1(찜 목록)·A14(공고 요약)로 받는다(-795 결정 2).
 * F6에 이 값이 없어서다. 카드가 몇 장뿐이고 공고 상세와 같은 키라 캐시를 같이 쓴다.
 * 실패해도 카드는 F6 값만으로 그린다.
 */
export function useSavedHouseCardDetail(
  noticeId: string,
  recruitUnitId: string,
  houseType: string,
): SavedHouseCardDetail {
  const summary = useNoticeSummary(noticeId);
  const likes = useQuery({
    queryKey: houseLikeKeys.list(noticeId, null),
    queryFn: () => listHouseLikes(noticeId, null),
  });
  const like =
    likes.data?.likes.find(
      (candidate) => candidate.recruitUnitId === recruitUnitId && candidate.houseType === houseType,
    ) ?? null;
  return {
    like,
    receipt: summary.data?.receipt ?? null,
    applyUrl: summary.data?.applyUrl ?? null,
  };
}

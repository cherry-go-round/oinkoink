import { useQuery } from '@tanstack/react-query';

import { listSavedHouses } from '@/features/houseLike/api';
import { houseLikeKeys } from '@/features/houseLike/queryKeys';

/**
 * 신청 관리 「진행 중」 탭의 저장됨 카드(F6, -594). B2와 따로 불러 실패해도 기록 카드는 그대로 보인다.
 * 월드컵에서 저장한 뒤 같은 키를 다시 받아 바로 보인다.
 */
export function useSavedHouses(isEnabled: boolean) {
  const query = useQuery({
    queryKey: houseLikeKeys.savedList(),
    queryFn: listSavedHouses,
    enabled: isEnabled,
  });
  return isEnabled ? (query.data ?? null) : null;
}

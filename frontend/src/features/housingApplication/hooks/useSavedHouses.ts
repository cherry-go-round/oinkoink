import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { clearSavedHouse, listSavedHouses } from '@/features/houseLike/api';
import { houseLikeKeys } from '@/features/houseLike/queryKeys';

/**
 * 신청 관리 「신청 전」 탭(F6, -795). B2와 따로 불러 실패해도 진행 중·종료 탭은 그대로 보인다.
 * 처음 열 탭을 고를 때도 쓰므로 탭과 상관없이 받는다. 월드컵·주택 탭에서 정한 뒤 같은 키를 다시 받아 바로 보인다.
 */
export function useSavedHouses() {
  return useQuery({
    queryKey: houseLikeKeys.savedList(),
    queryFn: listSavedHouses,
  });
}

/** 「목록에서 삭제」(F5). 찜은 남는다. 찜·신청할 주택을 쓰는 화면을 모두 새로 받는다. */
export function useSavedHouseRemoval(onError: () => void) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: clearSavedHouse,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: houseLikeKeys.all }),
    onError,
  });
}

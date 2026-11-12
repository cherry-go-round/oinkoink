import { useQuery } from '@tanstack/react-query';

import { listStatusConfirmations } from '../api';
import { statusConfirmationKeys } from '../queryKeys';

/** B18 물어볼 건. 같은 실행 동안은 다시 부르지 않고(staleTime), 실패해도 다시 시도하지 않는다(팝업이라 오류를 띄우지 않는다). */
export function useStatusConfirmations(isEnabled: boolean) {
  return useQuery({
    queryKey: statusConfirmationKeys.list(),
    queryFn: listStatusConfirmations,
    enabled: isEnabled,
    staleTime: Infinity,
    retry: false,
  });
}

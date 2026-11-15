import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { readChecklist, toggleChecklist, writeChecklist } from '../houseSearchChecklist';
import { applicationKeys } from '../queryKeys';

/**
 * 물색형 할 일 체크(-804). 기기에 저장한 값을 react-query로 읽고 쓴다.
 * effect에서 setState 하지 않으려고 저장소도 query로 다룬다.
 * 저장이 실패하면 체크가 되돌아간다(기기 저장소가 막힌 경우).
 */
export function useHouseSearchChecklist(applicationId: string) {
  const queryClient = useQueryClient();
  const queryKey = applicationKeys.taskChecklist(applicationId);
  const query = useQuery({
    queryKey,
    queryFn: () => readChecklist(applicationId),
  });
  const checked = query.data ?? [];
  const mutation = useMutation({
    mutationFn: (next: string[]) => writeChecklist(applicationId, next),
    onMutate: (next) => {
      const previous = queryClient.getQueryData<string[]>(queryKey);
      queryClient.setQueryData(queryKey, next);
      return previous;
    },
    onError: (_error, _next, previous) => {
      queryClient.setQueryData(queryKey, previous ?? []);
    },
  });

  return {
    checked,
    // 그려질 때의 값이 아니라 캐시의 최신 값에서 뒤집는다.
    // 연달아 누르면 두 번째 누름이 첫 번째를 보지 못해 체크 하나가 덮인다.
    toggle: (taskKey: string) => {
      const latest = queryClient.getQueryData<string[]>(queryKey) ?? [];
      mutation.mutate(toggleChecklist(latest, taskKey));
    },
  };
}

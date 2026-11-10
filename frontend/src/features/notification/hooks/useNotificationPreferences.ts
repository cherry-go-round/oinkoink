import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { getNotificationPreferences, replaceNotificationPreferences } from '../preferencesApi';
import { notificationKeys } from '../queryKeys';
import type { NotificationChoices, NotificationPreferences } from '../types';

/** 알림 설정. 내 정보 탭 요약과 알림 설정 화면이 같이 본다. */
export function useNotificationPreferences() {
  return useQuery({
    queryKey: notificationKeys.preferences(),
    queryFn: getNotificationPreferences,
  });
}

/**
 * 알림 설정 저장. 화면을 먼저 바꾸고, 실패하면 이전 값으로 되돌린다.
 * 실패 안내(토스트)는 부르는 쪽이 `mutate`의 `onError`에서 한다.
 */
export function useNotificationPreferencesSaver() {
  const queryClient = useQueryClient();
  const queryKey = notificationKeys.preferences();

  return useMutation({
    mutationFn: replaceNotificationPreferences,
    onMutate: async (choices: NotificationChoices) => {
      await queryClient.cancelQueries({ queryKey });
      const previous = queryClient.getQueryData<NotificationPreferences>(queryKey);
      if (previous) {
        queryClient.setQueryData<NotificationPreferences>(queryKey, { ...previous, ...choices });
      }
      return { previous };
    },
    onError: (_error, _choices, context) => {
      if (context?.previous) {
        queryClient.setQueryData(queryKey, context.previous);
      }
    },
    onSuccess: (saved) => {
      queryClient.setQueryData(queryKey, saved);
    },
  });
}

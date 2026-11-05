import { useQueryClient, type QueryKey } from '@tanstack/react-query';
import { useFocusEffect } from 'expo-router';
import { useCallback, useRef } from 'react';

/**
 * 탭·화면에 다시 들어오면 queryKey로 시작하는 쿼리 중 지금 켜져 있는 것(enabled)만 다시 부른다
 * (명세 「호출 구성」의 「탭 복귀」·「화면 복귀」). 꺼 둔 쿼리는 부르지 않는다.
 * 처음 들어올 때는 useQuery가 이미 부르므로 건너뛴다.
 */
export function useRefetchOnFocus(queryKey: QueryKey) {
  const queryClient = useQueryClient();
  const isFirstFocus = useRef(true);
  // 배열은 렌더마다 새로 만들어지므로 내용으로 비교한다.
  const keyText = JSON.stringify(queryKey);

  useFocusEffect(
    useCallback(() => {
      if (isFirstFocus.current) {
        isFirstFocus.current = false;
        return;
      }
      queryClient.refetchQueries({ queryKey: JSON.parse(keyText) as QueryKey, type: 'active' });
    }, [queryClient, keyText]),
  );
}

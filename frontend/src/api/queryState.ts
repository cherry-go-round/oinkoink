// react-query 조회 결과를 화면이 쓰는 모양(`data`·`error`·`reload`)으로 바꾼다(-453).

import type { UseQueryResult } from '@tanstack/react-query';

export interface RequestState<T> {
  /** 받은 값. 받기 전이거나 실패했으면 null */
  data: T | null;
  /** 실패했으면 그 오류. 다시 부르는 중이면 null(불러오는 중으로 보인다) */
  error: Error | null;
  /** 같은 요청을 다시 부른다 */
  reload: () => void;
}

/**
 * 조회 결과를 화면용 상태로 바꾼다. 실패하면 이전에 받은 값을 보이지 않는다(COM-04: 실패 뒤 이전 판정을 대신 보이지 않음).
 * 앱 복귀 등으로 뒤에서 다시 받는 동안에는 받아 둔 값을 그대로 보인다.
 */
export function getRequestState<T>(query: UseQueryResult<T, Error>): RequestState<T> {
  const { data, error, isError, isFetching, refetch } = query;
  return {
    data: isError ? null : (data ?? null),
    error: isFetching ? null : error,
    reload: () => {
      refetch();
    },
  };
}

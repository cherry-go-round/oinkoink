// react-query 조회 결과를 화면이 쓰는 모양(`data`·`error`·`reload`)으로 바꾼다(-453, -717).

import type { UseQueryResult } from '@tanstack/react-query';

export interface RequestState<T> {
  /** 받은 값. 받기 전이면 null. 다시 받다 실패해도 받아 둔 값을 그대로 둔다(`hidesDataOnError`면 null) */
  data: T | null;
  /** 보여 줄 값 없이 실패했으면 그 오류(오류 화면). 다시 부르는 중이면 null(불러오는 중으로 보인다) */
  error: Error | null;
  /** 같은 요청을 다시 부른다 */
  reload: () => void;
}

export interface RequestStateOptions {
  /**
   * 다시 받다 실패하면 받아 둔 값을 보이지 않고 오류로 돌려준다. 낡은 값을 보면 잘못 판단할 수 있는 조회에만 쓴다.
   * 판정(조건·예상 순위)이 그렇다(COM-04: 실패 뒤 이전 판정을 대신 보이지 않음).
   */
  hidesDataOnError?: boolean;
}

/**
 * 조회 결과를 화면용 상태로 바꾼다. 다시 받다 실패해도 받아 둔 값을 그대로 보이고, 받아 둔 값이 없을 때만 오류를 돌려준다.
 * 앱 복귀 등으로 뒤에서 다시 받는 동안에도 받아 둔 값을 그대로 보인다.
 */
export function getRequestState<T>(
  query: UseQueryResult<T, Error>,
  { hidesDataOnError = false }: RequestStateOptions = {},
): RequestState<T> {
  const { data, error, isError, isFetching, refetch } = query;
  const shownData = hidesDataOnError && isError ? null : (data ?? null);
  return {
    data: shownData,
    error: isFetching || shownData !== null ? null : error,
    reload: () => {
      refetch();
    },
  };
}

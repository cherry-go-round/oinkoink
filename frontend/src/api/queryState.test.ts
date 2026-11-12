import { QueryClient, QueryObserver, type UseQueryResult } from '@tanstack/react-query';

import { getRequestState } from './queryState';

// 화면용 상태를 정하는 데 쓰는 칸만 채운 조회 결과
function createQueryResult(
  fields: Partial<Pick<UseQueryResult<string, Error>, 'data' | 'error' | 'isError' | 'isFetching'>>,
): UseQueryResult<string, Error> {
  return {
    data: undefined,
    error: null,
    isError: false,
    isFetching: false,
    refetch: jest.fn(),
    ...fields,
  } as unknown as UseQueryResult<string, Error>;
}

describe('조회 결과를 화면용 상태로 바꾸기', () => {
  test('받기 전에는 값과 오류가 없다', () => {
    const state = getRequestState(createQueryResult({ isFetching: true }));
    expect(state.data).toBeNull();
    expect(state.error).toBeNull();
  });

  test('받은 값은 다시 받는 동안에도 그대로 보인다', () => {
    const state = getRequestState(createQueryResult({ data: '공고', isFetching: true }));
    expect(state.data).toBe('공고');
  });

  test('받아 둔 값 없이 실패하면 오류를 돌려준다', () => {
    const error = new Error('실패');
    const state = getRequestState(createQueryResult({ error, isError: true }));
    expect(state.data).toBeNull();
    expect(state.error).toBe(error);
  });

  test('다시 받다 실패하면 받아 둔 값을 그대로 보이고 오류는 돌려주지 않는다', () => {
    const error = new Error('실패');
    const state = getRequestState(createQueryResult({ data: '이전 공고', error, isError: true }));
    expect(state.data).toBe('이전 공고');
    expect(state.error).toBeNull();
  });

  test('실패한 뒤 다시 부르는 동안에는 오류 대신 불러오는 중으로 보인다', () => {
    const error = new Error('실패');
    const state = getRequestState(createQueryResult({ error, isError: true, isFetching: true }));
    expect(state.data).toBeNull();
    expect(state.error).toBeNull();
  });

  test('다시 부르기는 refetch를 부른다', () => {
    const query = createQueryResult({});
    getRequestState(query).reload();
    expect(query.refetch).toHaveBeenCalledTimes(1);
  });
});

describe('실패 뒤 이전 값을 숨기는 조회(판정)', () => {
  test('다시 받다 실패하면 이전 판정을 보이지 않고 오류를 돌려준다', () => {
    const error = new Error('실패');
    const state = getRequestState(createQueryResult({ data: '이전 판정', error, isError: true }), {
      hidesDataOnError: true,
    });
    expect(state.data).toBeNull();
    expect(state.error).toBe(error);
  });

  test('다시 받는 동안에는 받아 둔 판정을 그대로 보인다', () => {
    const state = getRequestState(createQueryResult({ data: '판정', isFetching: true }), {
      hidesDataOnError: true,
    });
    expect(state.data).toBe('판정');
  });

  test('실패한 뒤 다시 부르는 동안에는 오류 대신 불러오는 중으로 보인다', () => {
    const error = new Error('실패');
    const state = getRequestState(
      createQueryResult({ data: '이전 판정', error, isError: true, isFetching: true }),
      { hidesDataOnError: true },
    );
    expect(state.data).toBeNull();
    expect(state.error).toBeNull();
  });
});

describe('재조회 실패 재현(실제 QueryClient, -713)', () => {
  test('캐시가 남고 기본은 이전 값을 유지하며, 판정 옵션은 숨긴다', async () => {
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const queryKey = ['refetch-failure'];
    const error = new Error('재조회 실패');
    let rejectRefetch!: (reason: Error) => void;
    const pendingRefetch = new Promise<string>((_resolve, reject) => {
      rejectRefetch = reject;
    });
    const queryFn = jest
      .fn()
      .mockResolvedValueOnce('이전 공고')
      .mockImplementationOnce(() => pendingRefetch);

    try {
      await queryClient.fetchQuery({ queryKey, queryFn });
      const observer = new QueryObserver<string, Error>(queryClient, {
        queryKey,
        queryFn,
        enabled: false,
      });
      const unsubscribe = observer.subscribe(() => {});

      try {
        expect(getRequestState(observer.getCurrentResult()).data).toBe('이전 공고');

        const refetch = observer.refetch();
        expect(observer.getCurrentResult().isFetching).toBe(true);
        expect(getRequestState(observer.getCurrentResult()).data).toBe('이전 공고');

        rejectRefetch(error);
        const result = await refetch;

        expect(queryFn).toHaveBeenCalledTimes(2);
        expect(result.isRefetchError).toBe(true);
        expect(queryClient.getQueryData(queryKey)).toBe('이전 공고');

        const state = getRequestState(result);
        expect(state.data).toBe('이전 공고');
        expect(state.error).toBeNull();

        const judgementState = getRequestState(result, { hidesDataOnError: true });
        expect(judgementState.data).toBeNull();
        expect(judgementState.error).toBe(error);
      } finally {
        unsubscribe();
      }
    } finally {
      queryClient.clear();
    }
  });
});

import type { UseQueryResult } from '@tanstack/react-query';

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

  test('실패하면 이전에 받은 값을 보이지 않고 오류를 돌려준다', () => {
    const error = new Error('실패');
    const state = getRequestState(createQueryResult({ data: '이전 판정', error, isError: true }));
    expect(state.data).toBeNull();
    expect(state.error).toBe(error);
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

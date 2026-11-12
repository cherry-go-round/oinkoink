import { ApiError } from './apiError';
import { queryClient } from './queryClient';

const retry = queryClient.getDefaultOptions().queries?.retry as (
  failureCount: number,
  error: Error,
) => boolean;

describe('react-query 재시도 규칙', () => {
  test.each([401, 404, 500])('서버가 답한 HTTP 오류 %i는 다시 보내지 않는다', (status) => {
    expect(retry(0, new ApiError(status, 'CODE', 'message'))).toBe(false);
  });

  test('응답을 받지 못한 네트워크 오류는 한 번만 다시 보낸다', () => {
    const networkError = new TypeError('Network request failed');
    expect(retry(0, networkError)).toBe(true);
    expect(retry(1, networkError)).toBe(false);
  });
});

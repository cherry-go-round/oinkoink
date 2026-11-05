// 서버 데이터 요청(react-query) 공통 설정. 앱 전체가 이 QueryClient 하나를 쓴다(-419·-453).

import { QueryClient } from '@tanstack/react-query';

import { ApiError } from './apiError';

/**
 * 실패한 요청을 다시 보낼지. 서버가 답한 HTTP 오류(ApiError: 401·404·5xx 등)는 다시 보내지 않는다.
 * 401 재발급은 requestApi가 이미 하고, 404는 「준비 중」으로 바로 보여야 하며, 나머지는 「다시 시도」 버튼으로 맡긴다.
 * 응답을 받지 못한 네트워크 오류만 한 번 더 보낸다.
 */
export function shouldRetryQuery(failureCount: number, error: Error): boolean {
  return !(error instanceof ApiError) && failureCount < 1;
}

// staleTime은 기본값 0: 명세가 진입·복귀마다 새로 부르라고 해서, 캐시는 다시 부르는 동안 이전 값을 보이고
// 다른 화면에서 무효로 만드는 데만 쓴다.
export const queryClient = new QueryClient({
  defaultOptions: {
    queries: { retry: shouldRetryQuery },
  },
});

import { ApiError } from '@/api/apiError';

import { getErrorStateKind } from './ErrorState';

describe('불러오기 실패 → 화면 종류', () => {
  test('서버에 닿지 못하면(status 0) 네트워크 오류다', () => {
    expect(getErrorStateKind(new ApiError(0, 'NETWORK_ERROR', 'message'))).toBe('network');
  });

  test.each([
    [500, 'INTERNAL_SERVER_ERROR'],
    [502, 'HTTP_502'],
    [400, 'VALIDATION_FAILED'],
  ])('서버 오류 %i(%s)는 처리 실패다', (status, code) => {
    expect(getErrorStateKind(new ApiError(status, code, 'message'))).toBe('failed');
  });

  test('일시 장애 503(SERVICE_UNAVAILABLE)은 점검이 아니라 처리 실패다', () => {
    expect(getErrorStateKind(new ApiError(503, 'SERVICE_UNAVAILABLE', 'message'))).toBe('failed');
  });

  test('503 점검 코드면 점검 중이다', () => {
    expect(getErrorStateKind(new ApiError(503, 'MAINTENANCE', 'message'))).toBe('maintenance');
  });

  test('ApiError가 아닌 오류는 처리 실패다', () => {
    expect(getErrorStateKind(new Error('공고를 불러오지 못했어요.'))).toBe('failed');
  });
});

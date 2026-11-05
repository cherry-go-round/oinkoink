import { ApiError } from '@/api/apiError';

import { getSaveErrorMessage, SAVE_ERROR_MESSAGES } from './saveErrors';

describe('온보딩 저장 실패 안내', () => {
  test('서버에 닿지 못하면 연결 확인, 값 거부(400)면 값 확인, 그 밖은 다시 시도', () => {
    expect(getSaveErrorMessage(new ApiError(0, 'NETWORK_ERROR', ''))).toBe(
      SAVE_ERROR_MESSAGES.network,
    );
    expect(getSaveErrorMessage(new ApiError(400, 'PROFILE_ANSWER_INVALID', ''))).toBe(
      SAVE_ERROR_MESSAGES.invalid,
    );
    expect(getSaveErrorMessage(new ApiError(500, 'INTERNAL_ERROR', ''))).toBe(
      SAVE_ERROR_MESSAGES.failed,
    );
    expect(getSaveErrorMessage(new Error('?'))).toBe(SAVE_ERROR_MESSAGES.failed);
  });
});

import { ApiError } from '@/api/apiError';

import { getSaveErrorMessage } from './saveErrors';

describe('온보딩 저장 실패 안내', () => {
  test('서버에 닿지 못하면 연결 확인, 값 거부(400)면 값 확인, 그 밖은 다시 시도', () => {
    expect(getSaveErrorMessage(new ApiError(0, 'NETWORK_ERROR', ''))).toBe(
      '인터넷 연결을 확인하고 다시 눌러 주세요.',
    );
    expect(getSaveErrorMessage(new ApiError(400, 'PROFILE_ANSWER_INVALID', ''))).toBe(
      '입력한 값을 저장할 수 없어요. 값을 확인해 주세요.',
    );
    expect(getSaveErrorMessage(new ApiError(500, 'INTERNAL_ERROR', ''))).toBe(
      '저장하지 못했어요. 다시 시도해 주세요.',
    );
    expect(getSaveErrorMessage(new Error('?'))).toBe('저장하지 못했어요. 다시 시도해 주세요.');
  });
});

import { ApiError } from '@/api/apiError';
import { requestApi } from '@/api/client';

import { getAdditionalQuestions } from './api';

jest.mock('@/api/client', () => ({
  ApiError: jest.requireActual('@/api/apiError').ApiError,
  requestApi: jest.fn(),
}));

const request = jest.mocked(requestApi);
const QUESTIONS_PATH = '/me/notices/notice-1/additional-questions';
const ASSESSMENT_PATH = '/me/notices/notice-1/assessment';
const ASSESSMENT_MISSING = new ApiError(404, 'ASSESSMENT_NOT_FOUND', '판정 기록이 없습니다.');
const RESPONSE = { questions: [] };

beforeEach(() => {
  request.mockReset();
});

describe('getAdditionalQuestions', () => {
  it('판정 기록이 없으면 판정을 만들고 질문을 한 번 다시 부른다', async () => {
    request
      .mockRejectedValueOnce(ASSESSMENT_MISSING)
      .mockRejectedValueOnce(ASSESSMENT_MISSING)
      .mockResolvedValueOnce({ tracks: [] })
      .mockResolvedValueOnce(RESPONSE);

    await expect(getAdditionalQuestions('notice-1', ['Q01-1'])).resolves.toBe(RESPONSE);

    expect(request.mock.calls.map(([method, path]) => [method, path])).toEqual([
      ['GET', QUESTIONS_PATH],
      ['GET', ASSESSMENT_PATH],
      ['POST', ASSESSMENT_PATH],
      ['GET', QUESTIONS_PATH],
    ]);
    expect(request).toHaveBeenLastCalledWith('GET', QUESTIONS_PATH, {
      query: { questionIds: ['Q01-1'] },
    });
  });

  it('다른 오류는 판정을 만들지 않고 그대로 던진다', async () => {
    const error = new ApiError(404, 'NOTICE_NOT_FOUND', '없는 공고입니다.');
    request.mockRejectedValueOnce(error);

    await expect(getAdditionalQuestions('notice-1')).rejects.toBe(error);

    expect(request).toHaveBeenCalledTimes(1);
  });
});

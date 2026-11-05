import { setAccessToken } from './authToken';
import { ApiError, requestApi } from './client';

// mock JSON 대신 실 API 경로(fetch)를 태운다.
jest.mock('./config', () => ({ apiBaseUrl: 'https://api.test', isMockApi: false }));

const fetchMock = jest.fn();

beforeEach(() => {
  fetchMock.mockReset();
  globalThis.fetch = fetchMock;
  setAccessToken(null);
});

function setFetchResponse(status: number, body?: unknown): void {
  fetchMock.mockResolvedValue({
    ok: status >= 200 && status < 300,
    status,
    json: () => (body === undefined ? Promise.reject(new Error('no body')) : Promise.resolve(body)),
  });
}

async function getApiError(promise: Promise<unknown>): Promise<ApiError> {
  try {
    await promise;
  } catch (error) {
    if (error instanceof ApiError) {
      return error;
    }
    throw error;
  }
  throw new Error('ApiError가 나지 않았다');
}

describe('requestApi', () => {
  it('성공하면 data를 돌려준다', async () => {
    setFetchResponse(200, { success: true, data: { id: 1 } });

    await expect(requestApi('GET', '/notices/1')).resolves.toEqual({ id: 1 });
  });

  it('success가 false면 서버 code로 ApiError를 던진다', async () => {
    setFetchResponse(200, {
      success: false,
      error: { code: 'NOTICE_CLOSED', message: '마감됐어요.' },
    });

    const error = await getApiError(requestApi('GET', '/notices/1'));
    expect(error).toMatchObject({ status: 200, code: 'NOTICE_CLOSED', message: '마감됐어요.' });
  });

  it.each([401, 404, 409])('HTTP %d면 status와 서버 code를 그대로 둔다', async (status) => {
    setFetchResponse(status, { success: false, error: { code: 'SERVER_CODE', message: '실패' } });

    const error = await getApiError(requestApi('GET', '/notices/1'));
    expect(error).toMatchObject({ status, code: 'SERVER_CODE' });
  });

  it('HTTP 오류에 본문이 없으면 HTTP_<status> code를 쓴다', async () => {
    setFetchResponse(500);

    const error = await getApiError(requestApi('GET', '/notices/1'));
    expect(error).toMatchObject({ status: 500, code: 'HTTP_500' });
  });

  it('서버에 닿지 못하면 status 0, NETWORK_ERROR', async () => {
    fetchMock.mockRejectedValue(new TypeError('Network request failed'));

    const error = await getApiError(requestApi('GET', '/notices/1'));
    expect(error).toMatchObject({ status: 0, code: 'NETWORK_ERROR' });
  });

  it('쿼리 배열은 같은 이름을 반복하고 undefined는 뺀다', async () => {
    setFetchResponse(200, { success: true, data: [] });

    await requestApi('GET', '/notices', {
      query: { agency: ['LH', 'SH'], page: 0, keyword: undefined },
    });

    expect(fetchMock.mock.calls[0][0]).toBe('https://api.test/notices?agency=LH&agency=SH&page=0');
  });

  it('토큰이 있으면 Authorization 헤더를, 본문이 있으면 JSON 헤더를 붙인다', async () => {
    setFetchResponse(200, { success: true, data: null });
    setAccessToken('token-123');

    await requestApi('POST', '/assessments', { body: { noticeId: 1 } });

    const init = fetchMock.mock.calls[0][1];
    expect(init.headers).toMatchObject({
      Authorization: 'Bearer token-123',
      'Content-Type': 'application/json',
    });
    expect(init.body).toBe('{"noticeId":1}');
  });
});

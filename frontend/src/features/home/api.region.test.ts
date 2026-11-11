import { requestApi } from '@/api/client';

import { getHomeNoticeCounts, listHomeSchedules } from './api';

jest.mock('@/api/client', () => ({ requestApi: jest.fn() }));

const request = jest.mocked(requestApi);

beforeEach(() => {
  request.mockReset();
  request.mockResolvedValue({ asOf: '2026-11-04T00:00:00+09:00', events: [] });
});

test.each([[[]], [['11110', '41111']]])(
  '홈의 두 요청은 선택한 지역 코드 %j를 전달한다',
  async (codes) => {
    await getHomeNoticeCounts(codes);
    await listHomeSchedules('2026-11-01', '2026-11-28', codes);

    expect(request).toHaveBeenNthCalledWith(1, 'GET', '/me/home/notice-counts', {
      query: { region: codes },
    });
    expect(request).toHaveBeenNthCalledWith(2, 'GET', '/me/home/schedules', {
      query: { from: '2026-11-01', to: '2026-11-28', region: codes, includeOverlapping: true },
    });
  },
);

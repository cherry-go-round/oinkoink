import { requestApi } from '@/api/client';

import { countSearchedNotices, searchNotices } from './api';

jest.mock('@/api/client', () => ({ requestApi: jest.fn() }));

const request = jest.mocked(requestApi);

beforeEach(() => {
  request.mockReset();
  request.mockResolvedValue({ totalCount: 0 });
});

test('검색은 접수 상태와 앞뒤 공백을 뺀 검색어만 보내고 필터·지역은 보내지 않는다', async () => {
  await searchNotices('closed', '  행복주택 ', 1);
  await countSearchedNotices('beforeReceipt', '행복주택');

  expect(request).toHaveBeenNthCalledWith(1, 'GET', '/notices', {
    query: { receiptStatus: ['CLOSED'], q: '행복주택', page: 1, size: 20 },
  });
  expect(request).toHaveBeenNthCalledWith(2, 'GET', '/notices/count', {
    query: { receiptStatus: ['UPCOMING'], q: '행복주택' },
  });
});

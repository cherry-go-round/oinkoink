import { requestApi } from '@/api/client';
import { findRegionByCode, nationwideRegion } from '@/features/home/regionData';
import type { InterestRegion } from '@/features/home/types';

import { countNotices, listNotices } from './api';
import { findMockNoticeList, initialFilters } from './mocks';

jest.mock('@/api/client', () => ({ requestApi: jest.fn() }));

const request = jest.mocked(requestApi);

function region(code: string): InterestRegion {
  const value = findRegionByCode(code);
  if (!value) throw new Error(`missing ${code}`);
  return value;
}

beforeEach(() => {
  request.mockReset();
  request.mockResolvedValue({ totalCount: 0 });
});

test.each([
  [
    [region('11000'), region('41310')],
    ['11000', '41310'],
  ],
  [[nationwideRegion], []],
])('A11·A13은 관심 지역을 5자리 코드로 보낸다', async (regions, codes) => {
  const filters = { ...initialFilters, regions };
  await listNotices('receiving', filters, 0);
  await countNotices('receiving', filters);

  expect(request).toHaveBeenNthCalledWith(1, 'GET', '/notices', {
    query: expect.objectContaining({ region: codes, page: 0 }),
  });
  expect(request).toHaveBeenNthCalledWith(2, 'GET', '/notices/count', {
    query: expect.objectContaining({ region: codes }),
  });
});

test('mock 목록은 지역 코드를 사전의 이름으로 바꿔 거른다', () => {
  const all = findMockNoticeList({ receiptStatus: ['UPCOMING', 'OPEN', 'CLOSED'] });
  const namyangju = findMockNoticeList({
    receiptStatus: ['UPCOMING', 'OPEN', 'CLOSED'],
    region: ['41360'],
  });

  expect(namyangju.totalCount).toBeGreaterThan(0);
  expect(namyangju.totalCount).toBeLessThan(all.totalCount);
});

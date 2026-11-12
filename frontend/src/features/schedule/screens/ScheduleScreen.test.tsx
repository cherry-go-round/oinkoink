import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, render, screen, waitFor } from '@testing-library/react-native';

import { ApiError } from '@/api/apiError';
import { MOCK_TODAY } from '@/features/home/mocks';
import { getMonthStart } from '@/utils/date';

import { listMonthSchedules } from '../api';
import { scheduleKeys } from '../queryKeys';
import type { MonthSchedules } from '../types';
import { ScheduleScreen } from './ScheduleScreen';

jest.mock('expo-router', () => ({
  useLocalSearchParams: () => ({}),
}));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));
jest.mock('@/api/config', () => ({ isMockApi: true }));
jest.mock('@/components/Icon', () => {
  function Icon() {
    return null;
  }
  return { Icon };
});
jest.mock('@/hooks/useInterestRegions', () => ({
  useInterestRegions: () => ({ regions: [], loadError: null }),
}));
jest.mock('@/hooks/useRefetchOnFocus', () => ({ useRefetchOnFocus: jest.fn() }));
jest.mock('../api', () => ({ listMonthSchedules: jest.fn() }));

describe('일정 화면의 재조회 실패', () => {
  test('캐시된 일정이 보이다가 재조회가 실패하면 오류 화면으로 바뀐다', async () => {
    // 화면의 retry 옵션을 그대로 두고 재시도 대기 시간만 줄인다.
    const queryClient = new QueryClient({ defaultOptions: { queries: { retryDelay: 0 } } });
    const monthStart = getMonthStart(MOCK_TODAY);
    const queryKey = [...scheduleKeys.month(monthStart, []), false];
    const cachedSchedules: MonthSchedules = {
      today: MOCK_TODAY,
      items: [
        {
          id: 'cached-schedule',
          kind: 'interest',
          noticeId: 'notice-1',
          noticeTitle: '캐시 공고',
          applicationId: null,
          event: 'APPLY',
          eventName: '접수',
          start: MOCK_TODAY,
          end: MOCK_TODAY,
          startTime: null,
          endTime: null,
          hasStart: true,
          hasEnd: true,
          isSingleDay: true,
          periodStart: { date: MOCK_TODAY, time: null },
          periodEnd: { date: MOCK_TODAY, time: null },
        },
      ],
    };
    const error = new ApiError(0, 'NETWORK_ERROR', '연결 실패');
    let rejectRequest!: (reason: Error) => void;
    const request = new Promise<MonthSchedules>((_resolve, reject) => {
      rejectRequest = reject;
    });
    jest.mocked(listMonthSchedules).mockReturnValue(request);
    queryClient.setQueryData(queryKey, cachedSchedules);

    const rendered = render(
      <QueryClientProvider client={queryClient}>
        <ScheduleScreen />
      </QueryClientProvider>,
    );

    try {
      await waitFor(() => expect(listMonthSchedules).toHaveBeenCalledTimes(1));
      expect(queryClient.isFetching({ queryKey })).toBe(1);
      expect(screen.getByText('캐시 공고 접수')).toBeTruthy();
      expect(screen.queryByText('일정을 불러오지 못했어요')).toBeNull();

      await act(async () => {
        rejectRequest(error);
      });

      await waitFor(() => expect(screen.getByText('일정을 불러오지 못했어요')).toBeTruthy());
      expect(screen.queryByText('캐시 공고 접수')).toBeNull();
      expect(screen.getByRole('button', { name: '다시 시도' })).toBeTruthy();
      expect(queryClient.getQueryState(queryKey)?.status).toBe('error');
      expect(queryClient.getQueryData(queryKey)).toEqual(cachedSchedules);
    } finally {
      rendered.unmount();
      queryClient.clear();
      jest.clearAllMocks();
    }
  }, 20000);
});

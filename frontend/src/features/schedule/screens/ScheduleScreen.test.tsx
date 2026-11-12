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

const ERROR_MESSAGE = '일정을 불러오지 못했어요';

function createSchedules(noticeTitle: string): MonthSchedules {
  return {
    today: MOCK_TODAY,
    items: [
      {
        id: `schedule-${noticeTitle}`,
        kind: 'interest',
        noticeId: 'notice-1',
        noticeTitle,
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
}

function createPendingRequest() {
  let rejectRequest!: (reason: Error) => void;
  const request = new Promise<MonthSchedules>((_resolve, reject) => {
    rejectRequest = reject;
  });
  return { request, rejectRequest };
}

// 화면의 retry 옵션을 그대로 두고 재시도 대기 시간만 줄인다.
function createQueryClient() {
  return new QueryClient({ defaultOptions: { queries: { retryDelay: 0 } } });
}

function getScheduleQueryKey() {
  return [...scheduleKeys.month(getMonthStart(MOCK_TODAY), []), false];
}

describe('일정 화면의 재조회 실패', () => {
  afterEach(() => {
    jest.clearAllMocks();
  });

  test('캐시된 일정이 보이다가 재조회가 실패해도 일정을 그대로 보인다', async () => {
    const queryClient = createQueryClient();
    const queryKey = getScheduleQueryKey();
    const cachedSchedules = createSchedules('캐시 공고');
    const error = new ApiError(0, 'NETWORK_ERROR', '연결 실패');
    const { request, rejectRequest } = createPendingRequest();
    jest.mocked(listMonthSchedules).mockReturnValue(request);
    queryClient.setQueryData(queryKey, cachedSchedules);

    const rendered = render(
      <QueryClientProvider client={queryClient}>
        <ScheduleScreen />
      </QueryClientProvider>,
    );

    try {
      await waitFor(() => expect(listMonthSchedules).toHaveBeenCalled());
      expect(screen.getByText('캐시 공고 접수')).toBeTruthy();

      await act(async () => {
        rejectRequest(error);
      });

      await waitFor(() => expect(queryClient.getQueryState(queryKey)?.status).toBe('error'));
      expect(queryClient.getQueryState(queryKey)?.fetchStatus).toBe('idle');
      expect(queryClient.getQueryData(queryKey)).toEqual(cachedSchedules);
      expect(screen.getByText('캐시 공고 접수')).toBeTruthy();
      expect(screen.queryByText(ERROR_MESSAGE)).toBeNull();
    } finally {
      rendered.unmount();
      queryClient.clear();
    }
  }, 20000);

  test('받아 둔 일정이 없을 때 실패하면 오류 화면을 보인다', async () => {
    const queryClient = createQueryClient();
    jest
      .mocked(listMonthSchedules)
      .mockRejectedValue(new ApiError(0, 'NETWORK_ERROR', '연결 실패'));

    const rendered = render(
      <QueryClientProvider client={queryClient}>
        <ScheduleScreen />
      </QueryClientProvider>,
    );

    try {
      await waitFor(() => expect(screen.getByText(ERROR_MESSAGE)).toBeTruthy());
      expect(screen.getByRole('button', { name: '다시 시도' })).toBeTruthy();
    } finally {
      rendered.unmount();
      queryClient.clear();
    }
  }, 20000);
});

import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, render, screen, waitFor } from '@testing-library/react-native';

import { ApiError } from '@/api/apiError';

import { getHousingApplicationList } from '../api';
import { findMockHousingApplications } from '../mocks';
import { applicationKeys } from '../queryKeys';
import type { HousingApplicationListResponse } from '../types';
import { ApplicationListScreen } from './ApplicationListScreen';

jest.mock('expo-router', () => ({
  router: { push: jest.fn(), setParams: jest.fn() },
  useFocusEffect: jest.fn(),
  useLocalSearchParams: () => ({}),
}));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));
jest.mock('@/api/config', () => ({ isMockApi: false }));
jest.mock('@/hooks/useRefetchOnFocus', () => ({ useRefetchOnFocus: jest.fn() }));
jest.mock('@/features/multipleApplication/hooks/useMultipleApplicationEvidenceSheet', () => ({
  openApplicationStatusEdit: jest.fn(),
  useMultipleApplicationEvidenceSheet: () => ({
    sheet: null,
    openEvidence: jest.fn(),
    openDocumentFor: jest.fn(),
  }),
}));
jest.mock('@/features/multipleApplication/hooks/useMultipleApplicationNotices', () => ({
  useApplicationNoticeBars: () => new Map(),
}));
jest.mock('@/features/notification/hooks/useNotificationConsentSheet', () => ({
  useNotificationConsentSheet: () => ({
    isOpen: false,
    acceptChoices: jest.fn(),
    close: jest.fn(),
  }),
}));
jest.mock('@/features/notification/components/NotificationConsentSheet', () => {
  function NotificationConsentSheet() {
    return null;
  }
  return { NotificationConsentSheet };
});
// 신청 전(F6) 목록. 테스트마다 바꿔 넣는다.
const mockSavedHouses = { items: [] as { noticeId: string; noticeTitle: string }[] };
jest.mock('../hooks/useSavedHouses', () => ({
  useSavedHouses: () => ({
    isPending: false,
    isLoadingError: false,
    data: { asOf: '2026-11-15T09:00:00+09:00', items: mockSavedHouses.items },
  }),
  useSavedHouseRemoval: () => ({ mutate: jest.fn() }),
}));
// 카드는 제목만 그린다. 이 테스트는 목록이 남는지와 안내만 본다.
jest.mock('../components/ActiveApplicationCard', () => {
  const { Text } = jest.requireActual('react-native');
  function ActiveApplicationCard({ application }: { application: { title: string } }) {
    return <Text>{application.title}</Text>;
  }
  return { ActiveApplicationCard };
});
// 기관 로고 이미지를 불러오는 카드는 이 테스트에서 쓰지 않는다.
jest.mock('../components/ClosedApplicationCard', () => {
  function ClosedApplicationCard() {
    return null;
  }
  return { ClosedApplicationCard };
});
jest.mock('../components/SavedHouseCard', () => {
  const { Text } = jest.requireActual('react-native');
  function SavedHouseCard({ item }: { item: { noticeTitle: string } }) {
    return <Text>{item.noticeTitle}</Text>;
  }
  return { SavedHouseCard };
});
jest.mock('../api', () => ({
  ...jest.requireActual('../api'),
  getHousingApplicationList: jest.fn(),
}));

const NETWORK_ERROR_MESSAGE = '인터넷에 연결되지 않았어요.';

function withTitle(
  response: HousingApplicationListResponse,
  noticeTitle: string,
): HousingApplicationListResponse {
  const [firstItem] = response.items;
  return { ...response, items: [{ ...firstItem, noticeTitle }] };
}

function createQueryClient() {
  return new QueryClient({ defaultOptions: { queries: { retryDelay: 0 } } });
}

describe('신청 관리 목록의 재조회 실패', () => {
  afterEach(() => {
    jest.clearAllMocks();
    mockSavedHouses.items = [];
  });

  test('다시 받다 실패해도 받아 둔 목록을 그대로 보인다', async () => {
    const queryClient = createQueryClient();
    const queryKey = applicationKeys.list('ACTIVE');
    const cachedResponse = withTitle(findMockHousingApplications('ACTIVE'), '캐시 신청');
    let rejectRequest!: (reason: Error) => void;
    const request = new Promise<HousingApplicationListResponse>((_resolve, reject) => {
      rejectRequest = reject;
    });
    jest.mocked(getHousingApplicationList).mockReturnValue(request);
    queryClient.setQueryData(queryKey, cachedResponse);
    // 받아 둔 값을 오래된 것으로 표시해 화면에 들어오면 다시 받게 한다.
    await queryClient.invalidateQueries({ queryKey });

    const rendered = render(
      <QueryClientProvider client={queryClient}>
        <ApplicationListScreen />
      </QueryClientProvider>,
    );

    try {
      await waitFor(() => expect(getHousingApplicationList).toHaveBeenCalled());
      expect(screen.getByText('캐시 신청')).toBeTruthy();

      await act(async () => {
        rejectRequest(new ApiError(0, 'NETWORK_ERROR', '연결 실패'));
      });

      await waitFor(() => expect(queryClient.getQueryState(queryKey)?.status).toBe('error'));
      expect(queryClient.getQueryState(queryKey)?.fetchStatus).toBe('idle');
      expect(screen.getByText('캐시 신청')).toBeTruthy();
      expect(screen.queryByText(NETWORK_ERROR_MESSAGE)).toBeNull();
    } finally {
      rendered.unmount();
      queryClient.clear();
    }
  }, 20000);

  test('받아 둔 목록이 없을 때 실패하면 오류 화면을 보인다', async () => {
    const queryClient = createQueryClient();
    jest
      .mocked(getHousingApplicationList)
      .mockRejectedValue(new ApiError(0, 'NETWORK_ERROR', '연결 실패'));

    const rendered = render(
      <QueryClientProvider client={queryClient}>
        <ApplicationListScreen />
      </QueryClientProvider>,
    );

    try {
      await waitFor(() => expect(screen.getByText(NETWORK_ERROR_MESSAGE)).toBeTruthy());
      expect(screen.getByRole('button', { name: '다시 시도' })).toBeTruthy();
    } finally {
      rendered.unmount();
      queryClient.clear();
    }
  }, 20000);
});

describe('신청 관리 세 탭(-795)', () => {
  afterEach(() => {
    jest.clearAllMocks();
    mockSavedHouses.items = [];
  });

  test('진행 중 기록이 없고 신청 전이 있으면 신청 전 탭을 먼저 연다', async () => {
    const queryClient = createQueryClient();
    const empty = { ...findMockHousingApplications('ACTIVE'), items: [] };
    jest.mocked(getHousingApplicationList).mockResolvedValue(empty);
    mockSavedHouses.items = [{ noticeId: 'n-1', noticeTitle: '신청 전 공고' }];

    const rendered = render(
      <QueryClientProvider client={queryClient}>
        <ApplicationListScreen />
      </QueryClientProvider>,
    );

    try {
      await waitFor(() => expect(screen.getByText('신청 전 공고')).toBeTruthy());
      expect(screen.getByRole('tab', { name: '신청 전', selected: true })).toBeTruthy();
    } finally {
      rendered.unmount();
      queryClient.clear();
    }
  }, 20000);

  test('진행 중 기록이 있으면 진행 중 탭을 열고, 신청 전 카드는 섞지 않는다', async () => {
    const queryClient = createQueryClient();
    jest
      .mocked(getHousingApplicationList)
      .mockResolvedValue(withTitle(findMockHousingApplications('ACTIVE'), '진행 중 신청'));
    mockSavedHouses.items = [{ noticeId: 'n-1', noticeTitle: '신청 전 공고' }];

    const rendered = render(
      <QueryClientProvider client={queryClient}>
        <ApplicationListScreen />
      </QueryClientProvider>,
    );

    try {
      await waitFor(() => expect(screen.getByText('진행 중 신청')).toBeTruthy());
      expect(screen.queryByText('신청 전 공고')).toBeNull();
    } finally {
      rendered.unmount();
      queryClient.clear();
    }
  }, 20000);
});

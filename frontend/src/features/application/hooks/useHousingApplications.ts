import { useQuery, useQueryClient } from '@tanstack/react-query';

import { isMockApi } from '@/api/config';
import type { HousingApplicationStatus, TerminationReason } from '@/utils/statusFlow';

import { getHousingApplicationList, toApplicationList } from '../api';
import { updateMockHousingApplication } from '../mocks';
import { applicationKeys } from '../queryKeys';
import type {
  ApplicationScope,
  HousingApplicationListItemResponse,
  HousingApplicationListResponse,
} from '../types';

/** B2 한 탭의 목록. 응답은 그대로 캐시에 두고 카드 모양으로 바꿔 돌려준다. */
export function useHousingApplications(scope: ApplicationScope) {
  return useQuery({
    queryKey: applicationKeys.list(scope),
    queryFn: () => getHousingApplicationList(scope),
    select: toApplicationList,
  });
}

/**
 * 진행 단계 수정. 지금은 캐시와 mock 저장소만 고친다. TODO(S15P31A303-208): 신청 상태 변경(B4) 저장을 붙인다.
 * - 계약 완료·미선정·취소·포기는 종료로 옮긴다(11/08 Figma 시안 C: 저장하면 바로 종료 목록).
 * - 그 밖의 상태는 진행 중 카드의 상태만 바꾼다.
 */
export function useApplicationStatusEditor() {
  const queryClient = useQueryClient();

  // 화면에 들어올 때마다 다시 부르므로(staleTime 0) mock 저장소에도 남겨야 수정한 값이 유지된다.
  function saveMockChange(
    applicationId: string,
    change: Partial<HousingApplicationListItemResponse>,
  ) {
    if (isMockApi) {
      updateMockHousingApplication(applicationId, change);
    }
  }

  function moveToClosed(
    applicationId: string,
    change: Partial<Pick<HousingApplicationListItemResponse, 'status' | 'terminationReason'>>,
  ) {
    let moved: HousingApplicationListItemResponse | undefined;
    queryClient.setQueryData<HousingApplicationListResponse>(
      applicationKeys.list('ACTIVE'),
      (previous) => {
        if (!previous) {
          return previous;
        }
        moved = previous.items.find((item) => item.applicationId === applicationId);
        return {
          ...previous,
          items: previous.items.filter((item) => item.applicationId !== applicationId),
        };
      },
    );
    if (!moved) {
      return;
    }
    const closedChange = { ...change, completed: true, nextSchedule: null };
    saveMockChange(applicationId, closedChange);
    const closedItem = { ...moved, ...closedChange };
    queryClient.setQueryData<HousingApplicationListResponse>(
      applicationKeys.list('CLOSED'),
      (previous) => (previous ? { ...previous, items: [closedItem, ...previous.items] } : previous),
    );
  }

  function changeStatus(applicationId: string, status: HousingApplicationStatus) {
    if (status === 'CONTRACTED') {
      moveToClosed(applicationId, { status, terminationReason: null });
      return;
    }
    saveMockChange(applicationId, { status });
    queryClient.setQueryData<HousingApplicationListResponse>(
      applicationKeys.list('ACTIVE'),
      (previous) =>
        previous
          ? {
              ...previous,
              items: previous.items.map((item) =>
                item.applicationId === applicationId ? { ...item, status } : item,
              ),
            }
          : previous,
    );
  }

  function terminate(applicationId: string, reason: TerminationReason) {
    // 종료한 기록도 status는 마지막 진행 상태로 둔다(명세 B2).
    moveToClosed(applicationId, { terminationReason: reason });
  }

  return { changeStatus, terminate };
}

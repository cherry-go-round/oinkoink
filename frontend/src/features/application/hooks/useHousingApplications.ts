import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { documentCheckKeys } from '@/features/documentCheck/queryKeys';
import type { HousingApplicationStatus } from '@/utils/statusFlow';

import { changeApplicationStatus, getHousingApplicationList, toApplicationList } from '../api';
import { applicationKeys } from '../queryKeys';
import type { ApplicationScope, ClosedReason } from '../types';

/** B2 한 탭의 목록. 응답은 그대로 캐시에 두고 카드 모양으로 바꿔 돌려준다. */
export function useHousingApplications(scope: ApplicationScope) {
  return useQuery({
    queryKey: applicationKeys.list(scope),
    queryFn: () => getHousingApplicationList(scope),
    select: toApplicationList,
  });
}

export type StatusEdit =
  | { kind: 'status'; applicationId: string; status: HousingApplicationStatus }
  | { kind: 'terminate'; applicationId: string; reason: ClosedReason };

/**
 * 계약 완료는 B4를 두 번 부른다. 명세 B4는 `CONTRACTED`로 저장해도 종료하지 않고
 * `CLOSED` + `CONTRACT_COMPLETED`로 따로 종료한다. 화면은 고르면 바로 종료로 옮긴다(Figma 시안 C).
 */
export async function saveStatusEdit(edit: StatusEdit): Promise<void> {
  if (edit.kind === 'terminate') {
    await changeApplicationStatus(edit.applicationId, {
      status: 'CLOSED',
      terminationReason: edit.reason,
    });
    return;
  }
  await changeApplicationStatus(edit.applicationId, { status: edit.status });
  if (edit.status === 'CONTRACTED') {
    await changeApplicationStatus(edit.applicationId, {
      status: 'CLOSED',
      terminationReason: 'CONTRACT_COMPLETED',
    });
  }
}

interface StatusEditorOptions {
  /** 계약 완료로 종료한 뒤 부른다. 화면은 축하 시트를 띄운다. */
  onContractCompleted?: (applicationId: string) => void;
  /** 미선정·취소·포기로 종료한 뒤 부른다. 상세는 목록 종료 탭으로 돌아간다. */
  onTerminated?: (applicationId: string) => void;
}

/**
 * 진행 단계 수정 저장(B4). 목록 카드와 상세가 같이 쓴다.
 * 저장하면 탭이 바뀔 수 있어 목록 두 탭·상세·다음 할 일을 모두 새로 받는다(명세 「신청 관리 호출 구성」).
 */
export function useApplicationStatusEditor({
  onContractCompleted,
  onTerminated,
}: StatusEditorOptions = {}) {
  const queryClient = useQueryClient();
  const mutation = useMutation({
    mutationFn: saveStatusEdit,
    onSuccess: async (_data, edit) => {
      // 단계가 바뀌면 서류 대상도 바뀌어 서류 준비 수(B22)도 다시 받는다(-621).
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: applicationKeys.all }),
        queryClient.invalidateQueries({ queryKey: documentCheckKeys.all }),
      ]);
      if (edit.kind === 'terminate') {
        onTerminated?.(edit.applicationId);
      } else if (edit.status === 'CONTRACTED') {
        onContractCompleted?.(edit.applicationId);
      }
    },
  });

  function changeStatus(applicationId: string, status: HousingApplicationStatus) {
    mutation.mutate({ kind: 'status', applicationId, status });
  }

  /** 미선정·취소·포기, 종료 기록에서는 「그 외 종료」(OTHER)도 */
  function terminate(applicationId: string, reason: ClosedReason) {
    mutation.mutate({ kind: 'terminate', applicationId, reason });
  }

  return {
    changeStatus,
    terminate,
    isSaving: mutation.isPending,
    /** 저장 실패. 다음 저장을 시작하면 지워진다 */
    hasSaveError: mutation.isError,
  };
}

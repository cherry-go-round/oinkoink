// 진행 단계 수정 저장(B4). useApplicationStatusEditor의 mutationFn이 쓴다.

import type { HousingApplicationStatus } from '@/utils/statusFlow';

import { changeApplicationStatus } from './api';
import type { ClosedReason } from './types';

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

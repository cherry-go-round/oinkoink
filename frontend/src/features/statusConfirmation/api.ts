// 07-5 지난 일정 결과 확인 API(B18·B19, BE -313). 답 저장은 신청 관리의 B4·B5를 그대로 쓴다.
// mock 모드에서는 api/mocks가 mocks.ts로 답한다.

import { requestApi, requestApiWithoutData } from '@/api/client';

import type { StatusConfirmationHide, StatusConfirmationsResponse } from './types';

/** B18 지금 물어볼 확인 건. 숨긴 건은 오지 않는다. */
export function listStatusConfirmations(): Promise<StatusConfirmationsResponse> {
  return requestApi<StatusConfirmationsResponse>(
    'GET',
    '/me/housing-applications/status-confirmations',
  );
}

/** B19 확인 건 하나를 오늘 하루 또는 계속 숨긴다. 상태는 바꾸지 않는다. */
export function hideStatusConfirmation(
  applicationId: string,
  confirmationKey: string,
  hide: StatusConfirmationHide,
): Promise<void> {
  return requestApiWithoutData(
    'PUT',
    `/me/housing-applications/${encodeURIComponent(applicationId)}/status-confirmations/hidden`,
    { body: { confirmationKey, hide } },
  );
}

// 중복신청 안내 API(B14·B15). mock 모드에서는 api/mocks가 mocks.ts로 답한다.
// 홈 카드는 B1 `multipleApplicationNotice`를 쓰므로 여기서 부르지 않는다.

import { requestApi } from '@/api/client';

import type { MultipleApplicationNoticesResponse } from './types';

/** B14 공고 상세(02)의 안내 전체. 내 진행 중 기록을 이 공고와 대조한다. */
export function listNoticeMultipleApplicationNotices(
  noticeId: string,
): Promise<MultipleApplicationNoticesResponse> {
  return requestApi<MultipleApplicationNoticesResponse>(
    'GET',
    `/me/notices/${encodeURIComponent(noticeId)}/multiple-application-notices`,
  );
}

/** B15 신청 기록 카드(07·07-6)의 안내 전체. 내 진행 중 기록 전체를 한 번에 대조한다. */
export function listApplicationMultipleApplicationNotices(): Promise<MultipleApplicationNoticesResponse> {
  return requestApi<MultipleApplicationNoticesResponse>(
    'GET',
    '/me/housing-applications/multiple-application-notices',
  );
}

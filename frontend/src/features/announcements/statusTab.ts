// 공고 목록 주소(`/announcements?status=…`)의 탭 값. 홈의 세 칸이 이 값을 넘긴다.

import type { AnnouncementStatusTab } from './types';

/** 목록 탭 순서. 상태 탭·검색 건수도 이 순서를 쓴다. */
export const STATUS_TABS: readonly AnnouncementStatusTab[] = [
  'beforeReceipt',
  'receiving',
  'closed',
];

function isStatusTab(value: string | undefined): value is AnnouncementStatusTab {
  return value !== undefined && (STATUS_TABS as readonly string[]).includes(value);
}

/** 주소의 `status` 값을 탭으로 읽는다. 없거나 모르는 값이면 접수 중이다. */
export function parseStatusTab(value: string | undefined): AnnouncementStatusTab {
  return isStatusTab(value) ? value : 'receiving';
}

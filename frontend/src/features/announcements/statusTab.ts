// 공고 목록 주소(`/announcements?status=…`)의 탭 값. 홈의 세 칸이 이 값을 넘긴다.

import type { AnnouncementStatusTab } from './types';

const STATUS_TABS: string[] = [
  'beforeReceipt',
  'receiving',
  'closed',
] satisfies AnnouncementStatusTab[];

function isStatusTab(value: string | undefined): value is AnnouncementStatusTab {
  return value !== undefined && STATUS_TABS.includes(value);
}

/** 주소의 `status` 값을 탭으로 읽는다. 없거나 모르는 값이면 접수 중이다. */
export function parseStatusTab(value: string | undefined): AnnouncementStatusTab {
  return isStatusTab(value) ? value : 'receiving';
}

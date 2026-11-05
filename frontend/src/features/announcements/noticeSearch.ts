// 공고 검색 화면의 탭 고르기(-327 검색 화면).

import type { AnnouncementStatusTab } from './types';

/** 접수 중이 비었을 때 다음으로 여는 순서 */
const FALLBACK_TABS: AnnouncementStatusTab[] = ['beforeReceipt', 'closed'];

/**
 * 검색 결과를 처음 열 탭. 접수 중을 먼저 열고, 접수 중이 0건이면 건수가 있는 첫 탭(접수 전 → 접수 마감)을 연다.
 * 건수를 아직 모르면 접수 중이다.
 */
export function getDefaultSearchTab(
  counts: Record<AnnouncementStatusTab, number | null>,
): AnnouncementStatusTab {
  if (counts.receiving !== 0) {
    return 'receiving';
  }
  return FALLBACK_TABS.find((tab) => (counts[tab] ?? 0) > 0) ?? 'receiving';
}

/** 세 탭을 모두 받았고 모두 0건인지 */
export function isSearchEmpty(counts: Record<AnnouncementStatusTab, number | null>): boolean {
  return Object.values(counts).every((count) => count === 0);
}

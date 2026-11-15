// 신청 관리 탭 고르기(-795).

import type { ApplicationListTab } from './types';

const LIST_TABS: ApplicationListTab[] = ['BEFORE', 'ACTIVE', 'CLOSED'];

/**
 * 주소로 받은 탭. `?tab=BEFORE|ACTIVE|CLOSED`, 예전 주소 `?scope=CLOSED`(과거 신청 상세의 종료·삭제 뒤)도 받는다.
 * 없으면 null → 기록을 받은 뒤 처음 탭을 고른다.
 */
export function parseListTab(
  tabParam: string | undefined,
  scopeParam: string | undefined,
): ApplicationListTab | null {
  const tab = LIST_TABS.find((candidate) => candidate === tabParam);
  if (tab) {
    return tab;
  }
  return scopeParam === 'CLOSED' ? 'CLOSED' : null;
}

/** 처음 열 탭. 진행 중 기록이 있으면 진행 중, 없고 신청 전이 있으면 신청 전, 둘 다 없으면 진행 중(-795 결정 4). */
export function getDefaultListTab(activeCount: number, beforeCount: number): ApplicationListTab {
  if (activeCount === 0 && beforeCount > 0) {
    return 'BEFORE';
  }
  return 'ACTIVE';
}

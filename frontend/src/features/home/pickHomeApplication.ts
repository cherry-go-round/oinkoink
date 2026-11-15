// 홈 「내 공고」에 보일 신청 기록 한 장(-820).

import type { ApplicationListItem } from '@/features/housingApplication/types';

/**
 * 다음 할 일 마감이 가장 가까운 진행 중 기록. 날짜가 없거나 지난 기록(`daysLeft`가 null)은 날짜 있는 기록 뒤로 보내고,
 * 같으면 B2 순서(최근 등록순)에서 앞선 기록이다. 기록이 없으면 null.
 */
export function pickHomeApplication(
  applications: readonly ApplicationListItem[],
): ApplicationListItem | null {
  let picked: ApplicationListItem | null = null;
  for (const application of applications) {
    if (picked === null || getDaysLeft(application) < getDaysLeft(picked)) {
      picked = application;
    }
  }
  return picked;
}

function getDaysLeft(application: ApplicationListItem): number {
  return application.nextTask?.daysLeft ?? Number.POSITIVE_INFINITY;
}

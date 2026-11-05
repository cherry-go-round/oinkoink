// 홈 서버 데이터의 react-query 키. 다른 화면에서 홈을 새로 받게 할 때도 이 키로 무효화한다
// (예: 신청 상태 변경 B4 성공 → homeKeys.applications()).

import type { DateKey } from '@/utils/date';

export const homeKeys = {
  all: ['home'] as const,
  /** A20 내게 맞는 공고 건수. regionCodes가 비면 전국 */
  noticeCounts: (regionCodes: string[]) => ['home', 'noticeCounts', regionCodes] as const,
  /** A21 공고 일정 */
  schedules: (from: DateKey, to: DateKey, regionCodes: string[]) =>
    ['home', 'schedules', from, to, regionCodes] as const,
  /** B1 진행 중 신청 기록 카드 */
  applications: () => ['home', 'applications'] as const,
};

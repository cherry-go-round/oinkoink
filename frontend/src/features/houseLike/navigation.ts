// 찜 흐름의 화면 이동. 다른 기능 화면을 가져오지 않고 src/app 주소로 옮긴다.

import { router } from 'expo-router';

import type { ApplicantType } from '@/features/noticeDetail/types';

/**
 * 이상형 월드컵(04)을 연다. 찜이 2개 이상일 때만 띠·팝업에서 열린다(-769).
 * 신청 유형은 대결 카드 주변 시설 네 번째 칸을 가르는 데 쓴다(-790).
 */
export function openWorldCup(
  noticeId: string,
  trackId: string | null,
  applicantType: ApplicantType | null,
): void {
  router.push({
    pathname: '/announcements/[id]/world-cup',
    params: {
      id: noticeId,
      ...(trackId ? { trackId } : {}),
      ...(applicantType ? { applicantType } : {}),
    },
  });
}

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

/**
 * 생활환경 비교(-796)를 연다. 시트가 아니라 페이지라서 뒤로 가면 대결 화면이 그대로 남는다(11/14).
 * 주소에 두 주택 키(`recruitUnitId:houseType`)를 싣는다.
 */
export function openLifestyleCompare(
  noticeId: string,
  trackId: string | null,
  leftKey: string,
  rightKey: string,
): void {
  router.push({
    pathname: '/announcements/[id]/lifestyle-compare',
    params: {
      id: noticeId,
      left: leftKey,
      right: rightKey,
      ...(trackId ? { trackId } : {}),
    },
  });
}

// 찜 흐름의 화면 이동. 다른 기능 화면을 가져오지 않고 src/app 주소로 옮긴다.

import { router } from 'expo-router';
import { Linking } from 'react-native';

import type { ApplicantType } from '@/features/noticeDetail/types';

import type { SavedHouseNextKind } from './savedHouseSheet';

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

/**
 * 04-3 정하기 완료 시트의 「다음에 할 일」 첫 줄(11/14). 결승과 주택 탭에서 같이 쓴다.
 * 접수 중은 공급기관 페이지(앱 밖, ↗), 접수 전은 이 공고의 일정 탭, 마감은 신청 기록 등록으로 간다.
 * 앱 안으로 옮기는 두 경우는 부르는 쪽이 시트를 먼저 닫는다.
 */
export function openSavedHouseNextStep(
  kind: SavedHouseNextKind,
  noticeId: string,
  applyUrl: string | null | undefined,
  onError: (message: string) => void,
): void {
  if (kind === 'APPLY') {
    if (applyUrl) {
      Linking.openURL(applyUrl).catch(() => onError('페이지를 열지 못했어요'));
    }
    return;
  }
  if (kind === 'SCHEDULE') {
    router.navigate(`/announcements/${noticeId}?tab=schedule`);
    return;
  }
  // 공고를 고정한 채 등록을 연다(-795)
  router.navigate({ pathname: '/applications/new', params: { noticeId } });
}

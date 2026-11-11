// 찜 흐름의 화면 이동. 다른 기능 화면을 가져오지 않고 src/app 주소로 옮긴다.

import { router } from 'expo-router';

/**
 * 이상형 월드컵(04)을 연다. 찜이 1개면 그 화면이 대결 없이 저장 확인(04-2)을 보인다.
 * 공고 상세 입구 줄·찜 직후 팝업·「다시 고르기」가 쓴다.
 */
export function openWorldCup(noticeId: string, trackId: string | null): void {
  router.push({
    pathname: '/announcements/[id]/world-cup',
    params: trackId ? { id: noticeId, trackId } : { id: noticeId },
  });
}

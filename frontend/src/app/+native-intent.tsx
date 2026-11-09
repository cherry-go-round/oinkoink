import {
  getAnnouncementPath,
  getNoticeIdFromKakaoLink,
  setPendingSharedNoticeId,
} from '@/features/announcementDetail/sharedNoticeLink';
import { KAKAO_CALLBACK_PATH } from '@/features/auth/kakaoAuthorization';

/**
 * 앱으로 들어온 딥링크를 화면 주소로 바꾸기 전에 거른다(앱 전용, 웹은 쓰지 않는다).
 * 카카오 로그인 결과(`…/auth/kakao/callback?code=…`)는 로그인을 시작한 화면이 직접 받으므로
 * 화면을 옮기지 않는다(가입 화면의 약관 동의 상태 유지). 앱이 이 링크로 새로 켜졌으면 첫 화면으로 간다.
 * 카카오톡 공유 메시지(`kakao{앱 키}://kakaolink?noticeId=…`)는 그 공고 상세로 보낸다(-564).
 * 로그인 전이면 시작 화면이 대신 뜨므로, 공고 id를 기억해 두고 로그인 뒤 연다(app/_layout.tsx).
 */
export function redirectSystemPath({ path, initial }: { path: string; initial: boolean }) {
  try {
    if (path.includes(KAKAO_CALLBACK_PATH)) {
      return initial ? '/' : null;
    }
    const sharedNoticeId = getNoticeIdFromKakaoLink(path);
    if (sharedNoticeId !== null) {
      if (!sharedNoticeId) {
        return '/';
      }
      setPendingSharedNoticeId(sharedNoticeId);
      return getAnnouncementPath(sharedNoticeId);
    }
    return path;
  } catch {
    return '/';
  }
}

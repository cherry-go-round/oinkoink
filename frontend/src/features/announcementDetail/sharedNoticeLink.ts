// 카카오톡 공유 메시지로 앱이 열릴 때의 처리(FE -564, API 명세 「A14 카카오톡 공유 메시지」).
// Android 카카오톡은 `kakao{네이티브 앱 키}://kakaolink?noticeId=…`로 앱을 연다.
// 공고 상세는 로그인해야 열리므로, 로그인 전에 들어오면 공고 id를 기억했다가 로그인 뒤 연다.

/**
 * 카카오톡 공유 링크면 공고 id, 아니면 null. 공유 링크인데 id가 없으면 빈 문자열.
 * expo-router가 넘기는 값이 전체 주소인지 경로만인지 확인 전이라 `kakaolink?…`·`/kakaolink?…`도 받는다.
 */
export function getNoticeIdFromKakaoLink(url: string): string | null {
  if (!/^(kakao[0-9a-z]+:\/\/|\/?)kakaolink(?=[/?#]|$)/i.test(url)) {
    return null;
  }
  const match = /[?&]noticeId=([^&#]*)/.exec(url);
  return match ? decodeURIComponent(match[1]) : '';
}

/** 공고 상세 화면 주소. */
export function getAnnouncementPath(noticeId: string): string {
  return `/announcements/${encodeURIComponent(noticeId)}`;
}

/** 공유 링크로 들어와 아직 열지 못한 공고 id. 앱 메모리에만 두고, 앱을 끄면 사라진다. */
let pendingSharedNoticeId: string | null = null;

export function setPendingSharedNoticeId(noticeId: string | null): void {
  pendingSharedNoticeId = noticeId;
}

export function getPendingSharedNoticeId(): string | null {
  return pendingSharedNoticeId;
}

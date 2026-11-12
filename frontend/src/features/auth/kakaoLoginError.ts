// 앱 카카오 SDK(@react-native-kakao) 로그인 오류 판별. 네이티브 모듈을 가져오지 않아 단위 테스트할 수 있다.

/**
 * 사용자가 그만둔 것으로 보는 SDK 오류 코드. 카카오 Android SDK 오류 원인 이름이 그대로 코드로 온다.
 * - Cancelled: 카카오톡·카카오계정 로그인 화면을 닫음(ClientErrorCause.Cancelled)
 * - AccessDenied: 동의 화면에서 취소(AuthErrorCause.AccessDenied). 웹의 error=access_denied와 같다
 */
const USER_CANCEL_CODES = new Set(['Cancelled', 'AccessDenied']);

/** SDK 로그인 실패가 사용자의 취소인지. 취소면 안내 없이 시작 화면에 남긴다. */
export function isKakaoLoginCancelled(error: unknown): boolean {
  const code = (error as { code?: unknown } | null)?.code;
  return typeof code === 'string' && USER_CANCEL_CODES.has(code);
}

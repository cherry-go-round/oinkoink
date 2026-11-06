import { ApiError } from '@/api/client';

import { KakaoStateMismatchError } from './kakaoAuthorization';

/** 카카오 장애 등으로 서버가 잠시 처리하지 못함(BE AuthProviderUnavailableException). */
const SERVICE_UNAVAILABLE_STATUS = 503;

/** 웹에서 브라우저가 카카오 팝업을 막았을 때 expo-web-browser가 던지는 코드. */
const POPUP_BLOCKED_CODE = 'ERR_WEB_BROWSER_BLOCKED';

/** 서버 오류 코드(BE AuthExceptionHandler) → 화면 문구. */
const MESSAGE_BY_CODE: Record<string, string> = {
  LOGIN_FAILED: '아이디 또는 비밀번호가 맞지 않아요.',
  // 아이디 가입(-467). 코드 이름은 BE -470 AuthExceptionHandler와 같다.
  LOGIN_ID_DUPLICATED: '이미 쓰는 아이디예요. 다른 아이디를 입력해 주세요.',
  VALIDATION_FAILED: '아이디나 비밀번호가 규칙에 맞지 않아요. 안내를 확인해 주세요.',
  KAKAO_LOGIN_FAILED: '카카오 로그인에 실패했어요. 다시 시도해 주세요.',
  SIGNUP_TOKEN_INVALID: '가입 가능 시간이 지났어요. 카카오 로그인부터 다시 해 주세요.',
  REQUIRED_TERMS_NOT_AGREED: '필수 약관에 모두 동의해야 가입할 수 있어요.',
  NETWORK_ERROR: '인터넷에 연결되지 않았어요. 연결 상태를 확인해 주세요.',
};

/** 로그인·가입 실패를 화면 문구로 바꾼다. 따로 안내할 오류가 아니면 fallbackMessage. */
export function getAuthErrorMessage(error: unknown, fallbackMessage: string): string {
  if (error instanceof KakaoStateMismatchError) {
    return '카카오 로그인을 확인하지 못했어요. 다시 시도해 주세요.';
  }
  if (error instanceof ApiError) {
    const message = MESSAGE_BY_CODE[error.code];
    if (message) {
      return message;
    }
    if (error.status === SERVICE_UNAVAILABLE_STATUS) {
      return '카카오 로그인이 잠시 원활하지 않아요. 잠시 후 다시 시도해 주세요.';
    }
  }
  if ((error as { code?: unknown } | null)?.code === POPUP_BLOCKED_CODE) {
    return '브라우저가 카카오 로그인 창을 막았어요. 팝업을 허용하고 다시 시도해 주세요.';
  }
  return fallbackMessage;
}

/** 가입용 토큰이 만료·무효라 카카오 로그인부터 다시 해야 하는지. */
export function isSignupTokenInvalid(error: unknown): boolean {
  return error instanceof ApiError && error.code === 'SIGNUP_TOKEN_INVALID';
}

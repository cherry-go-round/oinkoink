// 카카오 로그인 콜백 페이지(screens/KakaoCallbackScreen)가 받은 결과를 어디로 넘길지 정한다.

import { getAppReturnUrlFromState, isAllowedAppReturnUrl } from './kakaoAuthorization';

/**
 * 콜백 페이지가 카카오 결과를 넘길 곳.
 * - app: 앱에서 시작한 로그인. state에 담긴 앱 주소로 넘긴다.
 * - webPopup: 웹에서 시작한 로그인. 팝업을 연 창에 넘기고 팝업을 닫는다.
 * - invalid: state의 앱 주소가 허용한 주소가 아니다.
 */
export type KakaoCallbackTarget =
  { kind: 'app'; url: string } | { kind: 'webPopup' } | { kind: 'invalid' };

/** 콜백 주소의 쿼리 문자열(`?code=…&state=…`)로 결과를 넘길 곳을 정한다. */
export function getKakaoCallbackTarget(query: string): KakaoCallbackTarget {
  const state = new URLSearchParams(query).get('state') ?? '';
  const appReturnUrl = getAppReturnUrlFromState(state);
  if (!appReturnUrl) {
    return { kind: 'webPopup' };
  }
  if (!isAllowedAppReturnUrl(appReturnUrl)) {
    return { kind: 'invalid' };
  }
  // 카카오가 붙인 code·state(취소면 error)를 그대로 앱 주소에 붙인다.
  return { kind: 'app', url: `${appReturnUrl}${query}` };
}

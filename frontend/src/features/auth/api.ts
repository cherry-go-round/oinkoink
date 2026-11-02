// 인증 API 호출 자리. 이 티켓(S15P31A303-193)은 화면·상태만 다루므로 서버를 부르지 않고 목 응답을 돌려준다.
// TODO(S15P31A303-322): 각 함수 안을 requestApi 호출로 바꾼다. 화면·AuthProvider는 그대로 둔다.
//   loginWithKakao → POST /auth/kakao/login, refreshTokens → POST /auth/token/refresh,
//   logout → POST /auth/logout, signup → 가입 API(S15P31A303-167)

import {
  DEFAULT_MOCK_LOGIN_SCENARIO,
  isMockLoginScenarioKey,
  mockLoginScenarios,
  mockTokens,
} from './mocks';
import type { KakaoLoginRequest, KakaoLoginResponse, SignupRequest, TokenResponse } from './types';

// 서버를 부르는 것처럼 짧게 기다려 로딩 상태가 보이게 한다.
const MOCK_DELAY_MS = 400;

function waitForMockResponse(): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, MOCK_DELAY_MS));
}

/** 카카오 인가 코드로 로그인한다. 목에서는 인가 코드가 목 시나리오 이름이다. */
export async function loginWithKakao(request: KakaoLoginRequest): Promise<KakaoLoginResponse> {
  await waitForMockResponse();
  const scenario = isMockLoginScenarioKey(request.authorizationCode)
    ? request.authorizationCode
    : DEFAULT_MOCK_LOGIN_SCENARIO;
  return mockLoginScenarios[scenario].response;
}

/** Refresh 토큰으로 Access·Refresh 토큰을 다시 받는다(회전). */
export async function refreshTokens(refreshToken: string): Promise<TokenResponse> {
  await waitForMockResponse();
  return { ...mockTokens, refreshToken };
}

/** 이 기기의 Refresh 토큰을 폐기한다. */
export async function logout(refreshToken: string): Promise<void> {
  void refreshToken;
  await waitForMockResponse();
}

/** 약관 동의와 가입용 토큰으로 가입한다. 응답 모양은 -167 계약 전 임시값이다. */
export async function signup(request: SignupRequest): Promise<TokenResponse> {
  void request;
  await waitForMockResponse();
  return mockTokens;
}

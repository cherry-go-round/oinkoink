// 인증 API(백엔드 domain/member AuthApi). 경로 앞의 `/api`는 기본 주소에 들어 있다.
// mock 모드면 client가 api/mocks의 응답을 돌려준다(로그인은 인가 코드 자리의 목 시나리오 이름으로 고른다).

import { requestApi, requestApiWithoutData } from '@/api/client';

import type {
  KakaoAuthorizeUrlResponse,
  KakaoLoginRequest,
  KakaoLoginResponse,
  KakaoTokenLoginRequest,
  LoginIdAvailabilityResponse,
  PasswordLoginRequest,
  PasswordLoginResponse,
  PasswordSignupRequest,
  SignupRequest,
  TokenResponse,
} from './types';

/** 카카오 로그인(인가) 화면 주소를 받는다. REST API 키·Redirect URI는 서버가 넣는다. */
export async function getKakaoAuthorizeUrl(): Promise<string> {
  const response = await requestApi<KakaoAuthorizeUrlResponse>('GET', '/auth/kakao/authorize-url');
  return response.url;
}

/** 카카오 인가 코드로 로그인한다. 신규 회원이면 가입용 토큰을 받는다. */
export function loginWithKakao(request: KakaoLoginRequest): Promise<KakaoLoginResponse> {
  return requestApi<KakaoLoginResponse>('POST', '/auth/kakao/login', { body: request });
}

/**
 * 앱 카카오 SDK가 준 액세스 토큰으로 로그인한다(BE -575). 응답은 인가 코드 로그인과 같다.
 * 만료·무효이거나 다른 앱의 토큰이면 401(KAKAO_LOGIN_FAILED).
 */
export function loginWithKakaoAccessToken(
  request: KakaoTokenLoginRequest,
): Promise<KakaoLoginResponse> {
  return requestApi<KakaoLoginResponse>('POST', '/auth/kakao/token-login', { body: request });
}

/** 아이디·비밀번호로 로그인한다. 틀리면 401(LOGIN_FAILED). */
export function loginWithPassword(request: PasswordLoginRequest): Promise<PasswordLoginResponse> {
  return requestApi<PasswordLoginResponse>('POST', '/auth/login', { body: request });
}

/** Refresh 토큰으로 Access·Refresh 토큰을 다시 받는다(회전). */
export function refreshTokens(refreshToken: string): Promise<TokenResponse> {
  return requestApi<TokenResponse>('POST', '/auth/token/refresh', { body: { refreshToken } });
}

/** 이 기기의 Refresh 토큰을 폐기한다. 이미 없거나 폐기된 토큰이어도 성공한다. */
export function logout(refreshToken: string): Promise<void> {
  return requestApiWithoutData('POST', '/auth/logout', { body: { refreshToken } });
}

/** 약관 동의와 가입용 토큰으로 가입한다. 같은 카카오 계정이 이미 회원이면 그 회원의 토큰을 받는다. */
export function signup(request: SignupRequest): Promise<TokenResponse> {
  return requestApi<TokenResponse>('POST', '/auth/signup', { body: request });
}

/**
 * 아이디·비밀번호로 가입한다(-467). 아이디 중복 409, 형식 오류 400, 필수 약관 미동의 400.
 * 경로는 BE -470의 `POST /api/auth/register`다.
 */
export function signupWithPassword(request: PasswordSignupRequest): Promise<TokenResponse> {
  return requestApi<TokenResponse>('POST', '/auth/register', { body: request });
}

/** 아이디를 쓸 수 있는지(중복이 아닌지) 확인한다(-467). 경로는 BE -470의 `GET /api/auth/login-id/available`다. */
export async function getLoginIdAvailability(loginId: string): Promise<boolean> {
  const response = await requestApi<LoginIdAvailabilityResponse>(
    'GET',
    '/auth/login-id/available',
    { query: { loginId } },
  );
  return response.available;
}

/** 온보딩을 마쳤는지(U3 내 프로필의 onboardingCompleted). 앱을 다시 켤 때 온보딩으로 이어 보낼지 정한다. */
export async function getOnboardingCompleted(): Promise<boolean> {
  const profile = await requestApi<{ onboardingCompleted: boolean }>('GET', '/members/me/profile');
  return profile.onboardingCompleted;
}

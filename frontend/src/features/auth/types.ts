// 인증 API 타입. 이름·필드는 백엔드 DTO(domain/member/application/dto)와 같다.

/** `GET /auth/kakao/authorize-url` 응답(`KakaoAuthorizeUrlResponse`). */
export interface KakaoAuthorizeUrlResponse {
  /** 카카오 인가 주소(REST API 키·Redirect URI 포함) */
  url: string;
}

/** 카카오 로그인 결과 상태(`LoginStatus`). */
export type LoginStatus = 'AUTHENTICATED' | 'SIGNUP_REQUIRED';

/** `POST /auth/kakao/login` 요청(`KakaoLoginRequest`). */
export interface KakaoLoginRequest {
  authorizationCode: string;
  redirectUri?: string;
  deviceId?: string;
}

/** `POST /auth/kakao/token-login` 요청(`KakaoTokenLoginRequest`, BE -575). 응답은 `KakaoLoginResponse`다. */
export interface KakaoTokenLoginRequest {
  /** 카카오 SDK가 준 액세스 토큰. 서버로 보내기만 하고 기기에 저장하지 않는다 */
  accessToken: string;
  deviceId?: string;
}

/** `POST /auth/login` 요청(`PasswordLoginRequest`). 시연용 테스트 계정만 아이디·비밀번호가 있다. */
export interface PasswordLoginRequest {
  loginId: string;
  password: string;
  deviceId?: string;
}

/** `POST /auth/login` 응답. 카카오 로그인의 기존 회원 응답과 같다. */
export type PasswordLoginResponse = Extract<KakaoLoginResponse, { status: 'AUTHENTICATED' }>;

/** `POST /auth/kakao/login` 응답(`KakaoLoginResponse`). 상태에 따라 채워지는 필드가 다르다. */
export type KakaoLoginResponse =
  | {
      status: 'AUTHENTICATED';
      accessToken: string;
      refreshToken: string;
      /** 온보딩(프로필 등록) 완료 여부. Home/온보딩으로 나눈다 */
      onboardingCompleted: boolean;
    }
  | {
      status: 'SIGNUP_REQUIRED';
      /** 가입용 임시 토큰. 가입 요청에 쓴다 */
      signupToken: string;
    };

/** 가입·`POST /auth/token/refresh` 응답(`TokenResponse`). Refresh 토큰은 재발급할 때마다 바뀐다. */
export interface TokenResponse {
  accessToken: string;
  refreshToken: string;
}

/** `POST /auth/signup` 요청(`SignupRequest`). 응답은 `TokenResponse`다. */
export interface SignupRequest {
  /** 카카오 로그인이 신규 회원에게 내린 가입용 임시 토큰(10분) */
  signupToken: string;
  agreedTermIds: TermId[];
  deviceId?: string;
}

/**
 * 아이디 가입 요청(-467). 응답은 `TokenResponse`다.
 * BE -470 `CredentialSignupRequest`와 필드가 같다.
 */
export interface PasswordSignupRequest {
  loginId: string;
  password: string;
  agreedTermIds: TermId[];
  deviceId?: string;
}

/** 아이디 중복 확인 응답(-467). BE `LoginIdAvailabilityResponse`는 loginId도 주지만 화면은 available만 쓴다. */
export interface LoginIdAvailabilityResponse {
  available: boolean;
}

/** 가입 화면의 약관 항목. */
export type TermId = 'service' | 'privacy' | 'sensitive';

export interface Term {
  id: TermId;
  title: string;
  isRequired: boolean;
}

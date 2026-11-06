import { ApiError } from '@/api/apiError';

import type {
  KakaoLoginResponse,
  LoginIdAvailabilityResponse,
  PasswordSignupRequest,
  TokenResponse,
} from './types';

// 카카오 로그인 목 시나리오. mock 모드(EXPO_PUBLIC_USE_MOCK)에서 api/mocks가 이 응답을 돌려준다.
// 개발 번들에서는 로그인·가입 화면의 MockScenarioSwitcher로 고른다.
export const mockLoginScenarios = {
  member: {
    label: '기존 회원',
    response: {
      status: 'AUTHENTICATED',
      accessToken: 'mock-access-token',
      refreshToken: 'mock-refresh-token',
      onboardingCompleted: true,
    },
  },
  memberWithoutOnboarding: {
    label: '온보딩 미완료',
    response: {
      status: 'AUTHENTICATED',
      accessToken: 'mock-access-token',
      refreshToken: 'mock-refresh-token',
      onboardingCompleted: false,
    },
  },
  newUser: {
    label: '신규 회원',
    response: { status: 'SIGNUP_REQUIRED', signupToken: 'mock-signup-token' },
  },
} satisfies Record<string, { label: string; response: KakaoLoginResponse }>;

export type MockLoginScenarioKey = keyof typeof mockLoginScenarios;

export const DEFAULT_MOCK_LOGIN_SCENARIO: MockLoginScenarioKey = 'member';

/** 가입·재발급 목 응답. */
export const mockTokens: TokenResponse = {
  accessToken: 'mock-access-token',
  refreshToken: 'mock-refresh-token',
};

/** 이미 쓰는 아이디로 응답할 목 아이디. BE의 시연용 테스트 계정 이름과 같다(-399). */
const MOCK_TAKEN_LOGIN_IDS = ['qx001', 'qx15'];

/** 아이디 중복 확인 목 응답(-467). */
export function findMockLoginIdAvailability(loginId: string): LoginIdAvailabilityResponse {
  return { available: !MOCK_TAKEN_LOGIN_IDS.includes(loginId) };
}

/** 아이디 가입 목 응답(-467). 이미 쓰는 아이디면 409를 흉내 낸다. */
export function signupMockWithPassword(request: PasswordSignupRequest): TokenResponse {
  if (MOCK_TAKEN_LOGIN_IDS.includes(request.loginId)) {
    throw new ApiError(409, 'LOGIN_ID_DUPLICATED', '이미 사용 중인 아이디입니다.');
  }
  return mockTokens;
}

export function isMockLoginScenarioKey(value: string): value is MockLoginScenarioKey {
  return value in mockLoginScenarios;
}

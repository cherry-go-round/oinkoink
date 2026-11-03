import type { KakaoLoginResponse, TokenResponse } from './types';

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

export function isMockLoginScenarioKey(value: string): value is MockLoginScenarioKey {
  return value in mockLoginScenarios;
}

import { createContext, useEffect, useRef, useState, type ReactNode } from 'react';

import {
  deleteRefreshToken,
  getRefreshToken,
  setAccessToken,
  setRefreshToken,
} from '@/api/authToken';

import * as authApi from './api';
import type { LoginStatus, TermId, TokenResponse } from './types';

/** checking: 저장된 로그인 정보를 확인하는 중(스플래시 유지) */
export type AuthStatus = 'checking' | 'signedOut' | 'signedIn';

export interface AuthContextValue {
  status: AuthStatus;
  /** 로그인 직후 온보딩 첫 화면으로 보내야 하는지. 앱을 다시 켜면 Home으로 간다 */
  isOnboardingPending: boolean;
  /** 카카오 로그인 결과 신규 회원이라 약관 동의를 기다리는 가입용 토큰 */
  pendingSignupToken: string | null;
  /** 인가 코드로 로그인한다. 신규 회원이면 가입용 토큰을 보관하고 SIGNUP_REQUIRED를 돌려준다 */
  loginWithKakao: (authorizationCode: string) => Promise<LoginStatus>;
  /** 보관한 가입용 토큰과 동의한 약관으로 가입하고 로그인 상태가 된다 */
  signup: (agreedTermIds: TermId[]) => Promise<void>;
  /** 가입을 그만두고 보관한 가입용 토큰을 버린다 */
  cancelSignup: () => void;
  finishOnboarding: () => void;
  logout: () => Promise<void>;
}

export const AuthContext = createContext<AuthContextValue | null>(null);

/**
 * 로그인 상태를 앱 전체에 제공한다. 앱을 켜면 기기에 저장된 Refresh 토큰으로 토큰을 다시 받아
 * 로그인 상태를 되살린다. 화면 이동은 루트 레이아웃의 Stack.Protected가 이 상태를 보고 정한다.
 */
export function AuthProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<AuthStatus>('checking');
  const [isOnboardingPending, setIsOnboardingPending] = useState(false);
  const [pendingSignupToken, setPendingSignupToken] = useState<string | null>(null);
  // 가입 화면은 한 번 누를 때 로그인 → 가입을 이어서 부른다. state는 다음 렌더에야 바뀌므로
  // signup이 방금 받은 가입용 토큰을 읽을 수 있게 ref에도 둔다.
  const pendingSignupTokenRef = useRef<string | null>(null);

  function updatePendingSignupToken(token: string | null) {
    pendingSignupTokenRef.current = token;
    setPendingSignupToken(token);
  }

  useEffect(() => {
    let isActive = true;

    async function restoreSession() {
      try {
        const refreshToken = await getRefreshToken();
        if (!refreshToken) {
          if (isActive) setStatus('signedOut');
          return;
        }
        const tokens = await authApi.refreshTokens(refreshToken);
        await saveTokens(tokens);
        if (isActive) setStatus('signedIn');
      } catch {
        // 만료·폐기된 토큰이거나 저장소를 읽지 못하면 처음부터 로그인한다.
        await clearTokens();
        if (isActive) setStatus('signedOut');
      }
    }

    restoreSession();
    return () => {
      isActive = false;
    };
  }, []);

  async function loginWithKakao(authorizationCode: string): Promise<LoginStatus> {
    const response = await authApi.loginWithKakao({ authorizationCode });
    if (response.status === 'SIGNUP_REQUIRED') {
      updatePendingSignupToken(response.signupToken);
      return response.status;
    }
    await saveTokens(response);
    updatePendingSignupToken(null);
    setIsOnboardingPending(!response.onboardingCompleted);
    setStatus('signedIn');
    return response.status;
  }

  async function signup(agreedTermIds: TermId[]): Promise<void> {
    const signupToken = pendingSignupTokenRef.current;
    if (!signupToken) {
      throw new Error('가입용 토큰이 없어요. 카카오 로그인부터 다시 해 주세요.');
    }
    const tokens = await authApi.signup({ signupToken, agreedTermIds });
    await saveTokens(tokens);
    updatePendingSignupToken(null);
    setIsOnboardingPending(true);
    setStatus('signedIn');
  }

  async function logout(): Promise<void> {
    const refreshToken = await getRefreshToken();
    if (refreshToken) {
      // 서버 폐기에 실패해도 이 기기에서는 로그아웃한다.
      await authApi.logout(refreshToken).catch(() => undefined);
    }
    await clearTokens();
    setIsOnboardingPending(false);
    setStatus('signedOut');
  }

  const value: AuthContextValue = {
    status,
    isOnboardingPending,
    pendingSignupToken,
    loginWithKakao,
    signup,
    cancelSignup: () => updatePendingSignupToken(null),
    finishOnboarding: () => setIsOnboardingPending(false),
    logout,
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

async function saveTokens(tokens: TokenResponse): Promise<void> {
  setAccessToken(tokens.accessToken);
  await setRefreshToken(tokens.refreshToken);
}

async function clearTokens(): Promise<void> {
  setAccessToken(null);
  await deleteRefreshToken().catch(() => undefined);
}

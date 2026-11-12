import { createContext, useEffect, useRef, useState, type ReactNode } from 'react';

import {
  deleteRefreshToken,
  getRefreshToken,
  setAccessToken,
  setRefreshToken,
  setSessionExpiredListener,
} from '@/api/authToken';
import { ApiError } from '@/api/client';
import { kakaoRedirectUri } from '@/api/config';

import * as authApi from './api';
import { logoutSession } from './logoutSession';
import type { KakaoCredential } from './kakaoAuthorization';
import type { LoginStatus, PasswordLoginResponse, TermId, TokenResponse } from './types';

/** checking: 저장된 로그인 정보를 확인하는 중(스플래시 유지) */
export type AuthStatus = 'checking' | 'signedOut' | 'signedIn';

export interface AuthContextValue {
  status: AuthStatus;
  /** 온보딩 화면으로 보내야 하는지. 앱을 다시 켜면 서버의 온보딩 완료 여부(U3)로 다시 정한다 */
  isOnboardingPending: boolean;
  /** 카카오 로그인 결과 신규 회원이라 약관 동의를 기다리는 가입용 토큰 */
  pendingSignupToken: string | null;
  /**
   * 카카오 로그인 결과(웹: 인가 코드, 앱: SDK 액세스 토큰)로 로그인한다.
   * 신규 회원이면 가입용 토큰을 보관하고 SIGNUP_REQUIRED를 돌려준다
   */
  loginWithKakao: (credential: KakaoCredential) => Promise<LoginStatus>;
  /** 아이디·비밀번호로 로그인한다. 틀리면 ApiError(LOGIN_FAILED)를 던진다 */
  loginWithPassword: (loginId: string, password: string) => Promise<void>;
  /** 보관한 가입용 토큰과 동의한 약관으로 가입하고 로그인 상태가 된다 */
  signup: (agreedTermIds: TermId[]) => Promise<void>;
  /** 아이디·비밀번호와 동의한 약관으로 가입하고 온보딩 대기 상태로 로그인된다(-467) */
  signupWithPassword: (loginId: string, password: string, agreedTermIds: TermId[]) => Promise<void>;
  /** 가입을 그만두고 보관한 가입용 토큰을 버린다 */
  cancelSignup: () => void;
  finishOnboarding: () => void;
  logout: () => Promise<void>;
}

export const AuthContext = createContext<AuthContextValue | null>(null);

/**
 * 로그인 상태를 앱 전체에 제공한다. 앱을 켜면 기기에 저장된 Refresh 토큰으로 토큰을 다시 받아
 * 로그인 상태를 되살리고, 온보딩을 마치지 않았으면 온보딩으로 이어 보낸다. 쓰는 중에 Refresh 토큰까지 거절되면(api/client) 로그아웃 상태로 바꾼다.
 * 화면 이동은 루트 레이아웃의 Stack.Protected가 이 상태를 보고 정한다.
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
        const isOnboardingDone = await authApi.getOnboardingCompleted().catch(() => true);
        if (isActive) {
          // 확인에 실패하면 Home으로 들어간다. 온보딩은 다음 로그인 때 다시 열린다.
          setIsOnboardingPending(!isOnboardingDone);
          setStatus('signedIn');
        }
      } catch (error) {
        if (isServerUnreachable(error)) {
          // 서버에 닿지 못했을 뿐이면 토큰을 두고 들어간다. 다음 요청의 401 재발급(api/client)이 이어받는다.
          if (isActive) setStatus('signedIn');
          return;
        }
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

  useEffect(() => {
    setSessionExpiredListener(() => {
      updatePendingSignupToken(null);
      setIsOnboardingPending(false);
      setStatus('signedOut');
    });
    return () => setSessionExpiredListener(null);
  }, []);

  async function loginWithKakao(credential: KakaoCredential): Promise<LoginStatus> {
    const response =
      credential.type === 'accessToken'
        ? await authApi.loginWithKakaoAccessToken({ accessToken: credential.accessToken })
        : // 로컬 확인용 Redirect URI를 썼으면 토큰 교환에도 같은 값을 보낸다. 없으면 서버 설정값을 쓴다.
          await authApi.loginWithKakao({
            authorizationCode: credential.authorizationCode,
            redirectUri: kakaoRedirectUri,
          });
    if (response.status === 'SIGNUP_REQUIRED') {
      updatePendingSignupToken(response.signupToken);
      return response.status;
    }
    await completeLogin(response);
    return response.status;
  }

  async function loginWithPassword(loginId: string, password: string): Promise<void> {
    const response = await authApi.loginWithPassword({ loginId, password });
    await completeLogin(response);
  }

  async function completeLogin(response: PasswordLoginResponse): Promise<void> {
    await saveTokens(response);
    updatePendingSignupToken(null);
    setIsOnboardingPending(!response.onboardingCompleted);
    setStatus('signedIn');
  }

  async function signup(agreedTermIds: TermId[]): Promise<void> {
    const signupToken = pendingSignupTokenRef.current;
    if (!signupToken) {
      throw new Error('가입용 토큰이 없어요. 카카오 로그인부터 다시 해 주세요.');
    }
    const tokens = await authApi.signup({ signupToken, agreedTermIds });
    await completeSignup(tokens);
  }

  async function signupWithPassword(
    loginId: string,
    password: string,
    agreedTermIds: TermId[],
  ): Promise<void> {
    const tokens = await authApi.signupWithPassword({ loginId, password, agreedTermIds });
    await completeSignup(tokens);
  }

  // 가입한 회원은 아직 프로필이 없으므로 온보딩부터 한다.
  async function completeSignup(tokens: TokenResponse): Promise<void> {
    await saveTokens(tokens);
    updatePendingSignupToken(null);
    setIsOnboardingPending(true);
    setStatus('signedIn');
  }

  async function logout(): Promise<void> {
    const refreshToken = await getRefreshToken();
    await logoutSession(refreshToken, authApi.logout, deleteRefreshToken, () =>
      setAccessToken(null),
    );
    setIsOnboardingPending(false);
    setStatus('signedOut');
  }

  const value: AuthContextValue = {
    status,
    isOnboardingPending,
    pendingSignupToken,
    loginWithKakao,
    loginWithPassword,
    signup,
    signupWithPassword,
    cancelSignup: () => updatePendingSignupToken(null),
    finishOnboarding: () => setIsOnboardingPending(false),
    logout,
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

/** 네트워크 오류(status 0)나 서버 장애(5xx)라 토큰이 유효한지 알 수 없는 경우. */
function isServerUnreachable(error: unknown): boolean {
  return error instanceof ApiError && (error.status === 0 || error.status >= 500);
}

async function saveTokens(tokens: TokenResponse): Promise<void> {
  setAccessToken(tokens.accessToken);
  await setRefreshToken(tokens.refreshToken);
}

async function clearTokens(): Promise<void> {
  setAccessToken(null);
  await deleteRefreshToken().catch(() => undefined);
}

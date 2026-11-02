// 로그인 토큰 보관 자리. Access 토큰은 메모리에만 두고, Refresh 토큰은 기기에 저장해
// 앱을 다시 켜도 로그인 상태를 되살린다(features/auth/AuthProvider).

import { deleteStoredValue, getStoredValue, setStoredValue } from './tokenStorage';

const REFRESH_TOKEN_KEY = 'auth.refreshToken';

let accessToken: string | null = null;

export function setAccessToken(token: string | null): void {
  accessToken = token;
}

export function getAccessToken(): string | null {
  return accessToken;
}

export function getRefreshToken(): Promise<string | null> {
  return getStoredValue(REFRESH_TOKEN_KEY);
}

export function setRefreshToken(token: string): Promise<void> {
  return setStoredValue(REFRESH_TOKEN_KEY, token);
}

export function deleteRefreshToken(): Promise<void> {
  return deleteStoredValue(REFRESH_TOKEN_KEY);
}

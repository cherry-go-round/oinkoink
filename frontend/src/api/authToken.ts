// 로그인 토큰 보관 자리. Access 토큰은 메모리에만 두고, Refresh 토큰은 기기에 저장해
// 앱을 다시 켜도 로그인 상태를 되살린다(features/auth/AuthProvider). 요청 중 Access 토큰이 만료되면
// client가 Refresh 토큰으로 다시 받고, 그마저 거절되면 세션 만료를 알린다.

import { Platform } from 'react-native';

import { deleteStoredValue, getStoredValue, setStoredValue } from '@/storage/deviceStorage';

const REFRESH_TOKEN_KEY = 'auth.refreshToken';

// 웹은 사생활 보호 모드 등에서 localStorage가 막혀도 저장 없이 동작한다(새로고침하면 로그아웃).
// 저장하지 못해도 이번 실행 동안은 메모리 토큰으로 동작한다. 앱은 실패를 그대로 알린다.
function ignoreWebStorageError<T>(request: Promise<T>, fallback: T): Promise<T> {
  return Platform.OS === 'web' ? request.catch(() => fallback) : request;
}

let accessToken: string | null = null;

export function setAccessToken(token: string | null): void {
  accessToken = token;
}

export function getAccessToken(): string | null {
  return accessToken;
}

export function getRefreshToken(): Promise<string | null> {
  return ignoreWebStorageError(getStoredValue(REFRESH_TOKEN_KEY), null);
}

export function setRefreshToken(token: string): Promise<void> {
  return ignoreWebStorageError(setStoredValue(REFRESH_TOKEN_KEY, token), undefined);
}

export function deleteRefreshToken(): Promise<void> {
  return ignoreWebStorageError(deleteStoredValue(REFRESH_TOKEN_KEY), undefined);
}

let sessionExpiredListener: (() => void) | null = null;

/** 로그인이 만료되어(Refresh 토큰까지 거절됨) 다시 로그인해야 할 때 부를 함수. AuthProvider가 등록한다. */
export function setSessionExpiredListener(listener: (() => void) | null): void {
  sessionExpiredListener = listener;
}

export function notifySessionExpired(): void {
  sessionExpiredListener?.();
}

// 백엔드 호출 공통 함수. 기본 주소·토큰·응답 껍데기·오류 변환·mock 전환을 한곳에서 처리한다.
// 엔드포인트별 함수(예: selectionMethods.ts)는 이 함수만 부른다.

import type { TokenResponse } from '@/features/auth/types';

import {
  deleteRefreshToken,
  getAccessToken,
  getRefreshToken,
  notifySessionExpired,
  setAccessToken,
  setRefreshToken,
} from './authToken';
import { apiBaseUrl, isMockApi } from './config';
import { findMockResponse } from './mocks';

type HttpMethod = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';

/** 백엔드 공통 응답 껍데기(`global/response/ApiResponse`). */
interface ApiEnvelope<T> {
  success: boolean;
  data?: T;
  error?: { code: string; message: string; errors?: unknown[] };
}

/** API 호출 실패. status 0은 네트워크 오류(서버에 닿지 못함). */
export class ApiError extends Error {
  readonly status: number;
  readonly code: string;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
  }
}

/** 쿼리 값. 배열은 같은 이름을 반복해 붙인다(`?agency=LH&agency=SH`). */
export type ApiQuery = Record<string, string | number | boolean | readonly string[] | undefined>;

interface RequestOptions {
  body?: unknown;
  query?: ApiQuery;
}

/**
 * API를 부르고 응답의 `data`를 돌려준다. 실패하면 `ApiError`를 던진다.
 * mock 모드면 서버 대신 `mocks/`의 JSON을 같은 껍데기로 돌려준다.
 */
export async function requestApi<T>(
  method: HttpMethod,
  path: string,
  options: RequestOptions = {},
): Promise<T> {
  const envelope = await requestEnvelope<T>(method, path, options);
  if (envelope.data === undefined) {
    throw toEnvelopeError(envelope);
  }
  return envelope.data;
}

/** 응답에 `data`가 없는 API(예: 로그아웃 `{ "success": true }`)를 부른다. 실패하면 `ApiError`를 던진다. */
export async function requestApiWithoutData(
  method: HttpMethod,
  path: string,
  options: RequestOptions = {},
): Promise<void> {
  await requestEnvelope<unknown>(method, path, options);
}

async function requestEnvelope<T>(
  method: HttpMethod,
  path: string,
  options: RequestOptions,
): Promise<ApiEnvelope<T>> {
  const envelope = isMockApi
    ? await getMockEnvelope<T>(method, path, options)
    : await fetchEnvelopeWithRefresh<T>(method, path, options);

  if (!envelope.success) {
    throw toEnvelopeError(envelope);
  }
  return envelope;
}

function toEnvelopeError(envelope: ApiEnvelope<unknown>): ApiError {
  return new ApiError(
    200,
    envelope.error?.code ?? 'UNKNOWN',
    envelope.error?.message ?? '알 수 없는 오류예요.',
  );
}

async function getMockEnvelope<T>(
  method: HttpMethod,
  path: string,
  options: RequestOptions,
): Promise<ApiEnvelope<T>> {
  const data = findMockResponse(method, path, options.body, options.query);
  if (data === undefined) {
    throw new ApiError(404, 'MOCK_NOT_FOUND', `mock 응답이 없어요: ${method} ${path}`);
  }
  return { success: true, data: data as T };
}

/**
 * Access 토큰이 만료되어 401을 받으면 Refresh 토큰으로 한 번 다시 받고 같은 요청을 다시 보낸다.
 * 인증 API(`/auth/`)는 401이 로그인·가입 실패라는 뜻이라 다시 보내지 않는다.
 */
async function fetchEnvelopeWithRefresh<T>(
  method: HttpMethod,
  path: string,
  options: RequestOptions,
): Promise<ApiEnvelope<T>> {
  try {
    return await fetchEnvelope<T>(method, path, options);
  } catch (error) {
    if (!(error instanceof ApiError) || error.status !== 401 || path.startsWith('/auth/')) {
      throw error;
    }
    const isRefreshed = await refreshSession();
    if (!isRefreshed) {
      throw error;
    }
    return fetchEnvelope<T>(method, path, options);
  }
}

let refreshingSession: Promise<boolean> | null = null;

/** 저장된 Refresh 토큰으로 토큰을 다시 받는다. 여러 요청이 한꺼번에 401을 받아도 재발급은 한 번만 한다. */
function refreshSession(): Promise<boolean> {
  refreshingSession ??= refreshStoredTokens().finally(() => {
    refreshingSession = null;
  });
  return refreshingSession;
}

async function refreshStoredTokens(): Promise<boolean> {
  const refreshToken = await getRefreshToken().catch(() => null);
  if (!refreshToken) {
    expireSession();
    return false;
  }
  try {
    const envelope = await fetchEnvelope<TokenResponse>('POST', '/auth/token/refresh', {
      body: { refreshToken },
    });
    if (!envelope.success || !envelope.data) {
      return false;
    }
    setAccessToken(envelope.data.accessToken);
    await setRefreshToken(envelope.data.refreshToken);
    return true;
  } catch (error) {
    // Refresh 토큰도 만료·폐기되었으면 다시 로그인해야 한다. 네트워크 오류면 토큰을 두고 다음 요청에서 다시 시도한다.
    if (error instanceof ApiError && error.status === 401) {
      expireSession();
    }
    return false;
  }
}

function expireSession(): void {
  setAccessToken(null);
  deleteRefreshToken().catch(() => undefined);
  notifySessionExpired();
}

async function fetchEnvelope<T>(
  method: HttpMethod,
  path: string,
  options: RequestOptions,
): Promise<ApiEnvelope<T>> {
  const token = getAccessToken();
  let response: Response;
  try {
    response = await fetch(buildUrl(path, options.query), {
      method,
      headers: {
        Accept: 'application/json',
        ...(options.body !== undefined ? { 'Content-Type': 'application/json' } : {}),
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
    });
  } catch {
    throw new ApiError(0, 'NETWORK_ERROR', '서버에 연결하지 못했어요.');
  }

  const envelope = (await response.json().catch(() => null)) as ApiEnvelope<T> | null;
  if (!response.ok) {
    throw new ApiError(
      response.status,
      envelope?.error?.code ?? `HTTP_${response.status}`,
      envelope?.error?.message ?? '요청을 처리하지 못했어요.',
    );
  }
  if (!envelope) {
    throw new ApiError(response.status, 'INVALID_RESPONSE', '응답을 읽지 못했어요.');
  }
  return envelope;
}

function buildUrl(path: string, query?: RequestOptions['query']): string {
  const search = new URLSearchParams();
  Object.entries(query ?? {}).forEach(([key, value]) => {
    if (Array.isArray(value)) {
      value.forEach((item) => search.append(key, item));
    } else if (value !== undefined) {
      search.append(key, String(value));
    }
  });
  const queryString = search.toString();
  return `${apiBaseUrl}${path}${queryString ? `?${queryString}` : ''}`;
}

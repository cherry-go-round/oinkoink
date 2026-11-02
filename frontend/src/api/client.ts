// 백엔드 호출 공통 함수. 기본 주소·토큰·응답 껍데기·오류 변환·mock 전환을 한곳에서 처리한다.
// 엔드포인트별 함수(예: selectionMethods.ts)는 이 함수만 부른다.

import { getAccessToken } from './authToken';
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
  const envelope = isMockApi
    ? await getMockEnvelope<T>(method, path, options)
    : await fetchEnvelope<T>(method, path, options);

  if (!envelope.success || envelope.data === undefined) {
    throw new ApiError(
      200,
      envelope.error?.code ?? 'UNKNOWN',
      envelope.error?.message ?? '알 수 없는 오류예요.',
    );
  }
  return envelope.data;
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

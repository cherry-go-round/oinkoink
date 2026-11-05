// API 호출 실패. client와 mocks가 같이 쓴다(mock도 오류 응답을 흉내 낼 수 있게 따로 둔다).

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

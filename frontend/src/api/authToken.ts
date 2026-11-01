// 로그인 접근 토큰 보관 자리. 지금은 메모리에만 둔다.
// TODO: 로그인 화면 티켓에서 기기 저장(SecureStore)과 토큰 갱신으로 바꾼다.

let accessToken: string | null = null;

export function setAccessToken(token: string | null): void {
  accessToken = token;
}

export function getAccessToken(): string | null {
  return accessToken;
}

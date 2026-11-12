/** 서버가 로그아웃을 확인한 뒤에만 이 기기의 인증 정보를 삭제한다. */
export async function logoutSession(
  refreshToken: string | null,
  revoke: (token: string) => Promise<void>,
  removeRefreshToken: () => Promise<void>,
  removeAccessToken: () => void,
): Promise<void> {
  if (!refreshToken) throw new Error('로그아웃할 세션을 확인할 수 없습니다.');
  await revoke(refreshToken);
  await removeRefreshToken();
  removeAccessToken();
}

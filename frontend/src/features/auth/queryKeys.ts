// 인증 서버 데이터의 react-query 키.

export const authKeys = {
  all: ['auth'] as const,
  /** 아이디 중복 확인(-467) */
  loginIdAvailability: (loginId: string) => ['auth', 'loginIdAvailability', loginId] as const,
};

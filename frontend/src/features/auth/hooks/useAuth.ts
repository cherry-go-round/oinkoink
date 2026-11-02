import { useContext } from 'react';

import { AuthContext, type AuthContextValue } from '../AuthProvider';

/** 로그인 상태와 로그인·가입·로그아웃 동작. AuthProvider 안에서만 쓴다. */
export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth는 AuthProvider 안에서만 쓸 수 있어요.');
  }
  return context;
}

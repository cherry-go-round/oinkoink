import { useLocalSearchParams } from 'expo-router';

import { TermScreen } from '@/features/auth/screens/TermScreen';

// 로그인한 회원이 내 정보 메뉴에서 보는 약관. (auth)의 약관은 로그인 전에만 열린다.
export default function MyInfoTermRoute() {
  const { termId } = useLocalSearchParams<{ termId: string }>();

  return <TermScreen termId={termId} />;
}

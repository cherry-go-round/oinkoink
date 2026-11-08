import { useLocalSearchParams } from 'expo-router';

import { PlaceholderScreen } from '@/components/PlaceholderScreen';
import { TermScreen } from '@/features/auth/screens/TermScreen';
import { TERM_CONTENTS } from '@/features/auth/termContents';
import { findTermById } from '@/features/auth/terms';

// 로그인한 회원이 내 정보 메뉴에서 보는 약관. (auth)의 약관은 로그인 전에만 열린다.
export default function MyInfoTermRoute() {
  const { termId } = useLocalSearchParams<{ termId: string }>();
  const term = findTermById(termId);

  if (!term) {
    return <PlaceholderScreen title="약관" />;
  }
  return <TermScreen term={term} content={TERM_CONTENTS[term.id]} />;
}

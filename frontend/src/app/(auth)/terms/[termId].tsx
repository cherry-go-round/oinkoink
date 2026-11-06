import { useLocalSearchParams } from 'expo-router';

import { PlaceholderScreen } from '@/components/PlaceholderScreen';
import { TermScreen } from '@/features/auth/screens/TermScreen';
import { TERM_CONTENTS } from '@/features/auth/termContents';
import { findTermById } from '@/features/auth/terms';

// 약관 본문(-469). 모르는 약관 id로 들어오면 자리 화면을 둔다.
export default function TermRoute() {
  const { termId } = useLocalSearchParams<{ termId: string }>();
  const term = findTermById(termId);

  if (!term) {
    return <PlaceholderScreen title="약관" />;
  }
  return <TermScreen term={term} content={TERM_CONTENTS[term.id]} />;
}

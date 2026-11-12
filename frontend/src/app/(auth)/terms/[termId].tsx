import { useLocalSearchParams } from 'expo-router';

import { TermScreen } from '@/features/auth/screens/TermScreen';

// 약관 본문(-469). 모르는 약관 id로 들어오면 자리 화면이 뜬다.
export default function TermRoute() {
  const { termId } = useLocalSearchParams<{ termId: string }>();

  return <TermScreen termId={termId} />;
}

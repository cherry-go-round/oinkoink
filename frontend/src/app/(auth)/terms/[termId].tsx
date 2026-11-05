import { useLocalSearchParams } from 'expo-router';

import { PlaceholderScreen } from '@/components/PlaceholderScreen';
import { findTermById } from '@/features/auth/terms';

// 약관 본문 자리. 약관 내용이 정해지면 채운다.
export default function TermRoute() {
  const { termId } = useLocalSearchParams<{ termId: string }>();

  return <PlaceholderScreen title={findTermById(termId)?.title ?? '약관'} />;
}

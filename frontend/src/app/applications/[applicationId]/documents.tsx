import { useLocalSearchParams } from 'expo-router';

import { DocumentChecklistScreen } from '@/features/documentCheck/screens/DocumentChecklistScreen';

// 서류 체크(10). 신청 상세의 「서류 준비 n / m」과 일정 탭의 「서류 준비하기 ›」에서 들어온다.
export default function DocumentChecklistRoute() {
  const { applicationId } = useLocalSearchParams<{ applicationId: string }>();
  return <DocumentChecklistScreen applicationId={applicationId} />;
}

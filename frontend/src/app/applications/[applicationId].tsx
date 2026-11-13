import { useLocalSearchParams } from 'expo-router';

import { ApplicationDetailScreen } from '@/features/housingApplication/screens/ApplicationDetailScreen';

// 신청 상세(07-6). 신청 관리 목록의 진행 중 카드에서 들어온다.
export default function ApplicationDetailRoute() {
  const { applicationId } = useLocalSearchParams<{ applicationId: string }>();
  return <ApplicationDetailScreen applicationId={applicationId} />;
}

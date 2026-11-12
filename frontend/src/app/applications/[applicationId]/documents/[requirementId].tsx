import { useLocalSearchParams } from 'expo-router';

import { DocumentDetailScreen } from '@/features/documentCheck/screens/DocumentDetailScreen';

// 서류 상세(10-1a·10-1b). 서류 체크(10)에서 서류 이름을 누르면 들어온다.
export default function DocumentDetailRoute() {
  const { applicationId, requirementId } = useLocalSearchParams<{
    applicationId: string;
    requirementId: string;
  }>();
  return <DocumentDetailScreen applicationId={applicationId} requirementId={requirementId} />;
}

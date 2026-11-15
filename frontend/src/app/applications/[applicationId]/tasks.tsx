import { useLocalSearchParams } from 'expo-router';

import { NextTaskScreen } from '@/features/housingApplication/screens/NextTaskScreen';

// 할 일 화면(B17). 신청 관리 진행 중 카드의 「다음 할 일」 상자에서 들어온다(-804).
export default function NextTaskRoute() {
  const { applicationId } = useLocalSearchParams<{ applicationId: string }>();
  return <NextTaskScreen applicationId={applicationId} />;
}

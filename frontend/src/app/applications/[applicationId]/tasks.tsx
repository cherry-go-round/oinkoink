import { useLocalSearchParams } from 'expo-router';

import { NextTaskScreen } from '@/features/housingApplication/screens/NextTaskScreen';

// 할 일 화면(B17). 신청 관리 진행 중 카드의 「다음 할 일」 상자에서 들어온다(-804).
// `tab=documents`면 「서류」 탭으로 연다(일정 달력 서류 제출 줄·옛 서류 체크 주소, -840).
export default function NextTaskRoute() {
  const { applicationId, tab } = useLocalSearchParams<{ applicationId: string; tab?: string }>();
  return (
    <NextTaskScreen
      applicationId={applicationId}
      initialTab={tab === 'documents' ? 'documents' : 'tasks'}
    />
  );
}

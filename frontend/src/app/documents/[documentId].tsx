import { useLocalSearchParams } from 'expo-router';

import { DocumentViewerScreen } from '@/features/evidence/screens/DocumentViewerScreen';

// 근거로 열 때는 A7 조회 단위(assessmentId·subjectType·subjectId)와 evidenceId를 쿼리로 받는다.
// 첨부를 그냥 열 때는 documentId만 온다.
export default function DocumentViewerRoute() {
  const { documentId, subjectId, evidenceId } = useLocalSearchParams<{
    documentId: string;
    subjectType?: string;
    subjectId?: string;
    assessmentId?: string;
    evidenceId?: string;
  }>();

  return (
    <DocumentViewerScreen documentId={documentId} subjectId={subjectId} evidenceId={evidenceId} />
  );
}

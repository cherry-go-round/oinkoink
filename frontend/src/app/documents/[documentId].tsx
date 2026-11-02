import { useLocalSearchParams } from 'expo-router';

import { readEvidenceSubject, type DocumentRouteParams } from '@/features/evidence/routeParams';
import { DocumentViewerScreen } from '@/features/evidence/screens/DocumentViewerScreen';

// 근거로 열 때는 근거 대상(A7·A8 조회 값과 시트 머리)과 evidenceId를 쿼리로 받는다(features/evidence/routeParams).
// 첨부를 그냥 열 때는 documentId만 온다.
export default function DocumentViewerRoute() {
  const params = useLocalSearchParams<DocumentRouteParams>();

  return (
    <DocumentViewerScreen
      documentId={params.documentId}
      subject={readEvidenceSubject(params)}
      evidenceId={params.evidenceId}
    />
  );
}

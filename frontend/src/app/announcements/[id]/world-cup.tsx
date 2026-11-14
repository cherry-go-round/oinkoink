import { useLocalSearchParams } from 'expo-router';

import { WorldCupScreen } from '@/features/houseLike/screens/WorldCupScreen';
import { readApplicantType } from '@/features/noticeDetail/routeParams';

// 이상형 월드컵(-594). 공고 상세 입구 띠·찜 직후 팝업·「다시 고르기」에서 공고 id와 보던 신청 구분(trackId),
// 신청 유형(applicantType, 대결 카드 시설 칸에 쓴다)을 받아 들어온다.
export default function WorldCupRoute() {
  const { id, trackId, applicantType } = useLocalSearchParams<{
    id: string;
    trackId?: string;
    applicantType?: string;
  }>();

  return (
    <WorldCupScreen
      noticeId={id}
      trackId={trackId ?? null}
      applicantType={readApplicantType(applicantType)}
    />
  );
}

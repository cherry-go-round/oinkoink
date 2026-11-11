import { useLocalSearchParams } from 'expo-router';

import { WorldCupScreen } from '@/features/houseLike/screens/WorldCupScreen';

// 이상형 월드컵(-594). 공고 상세 입구 줄·찜 직후 팝업·「다시 고르기」에서 공고 id와 보던 신청 구분(trackId)을 받아 들어온다.
export default function WorldCupRoute() {
  const { id, trackId } = useLocalSearchParams<{ id: string; trackId?: string }>();

  return <WorldCupScreen noticeId={id} trackId={trackId ?? null} />;
}

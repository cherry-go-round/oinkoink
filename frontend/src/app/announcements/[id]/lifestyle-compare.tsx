import { useLocalSearchParams } from 'expo-router';

import { LifestyleCompareScreen } from '@/features/houseLike/screens/LifestyleCompareScreen';

// 생활환경 비교(-796). 월드컵 대결 카드 아래 「생활환경 모두 비교하기」에서 두 주택 키를 싣고 들어온다.
// 시트가 아니라 페이지라서 뒤로 가면 대결 화면이 스택에 그대로 남는다(11/14 결정).
export default function LifestyleCompareRoute() {
  const { id, trackId, left, right } = useLocalSearchParams<{
    id: string;
    trackId?: string;
    left: string;
    right: string;
  }>();

  return (
    <LifestyleCompareScreen
      noticeId={id}
      trackId={trackId ?? null}
      leftKey={left}
      rightKey={right}
    />
  );
}

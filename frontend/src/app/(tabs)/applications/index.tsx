import { router } from 'expo-router';
import { View } from 'react-native';

import { Button } from '@/components/Button';
import { PlaceholderScreen } from '@/components/PlaceholderScreen';

// TODO(S15P31A303-206): 내 신청 목록(07). 홈 내 공고의 '전체 보기'에서 들어온다.
// 아래 등록 버튼은 임시 진입이다. -206의 빈 상태 「이력 등록」으로 바꾼다.
export default function ApplicationListRoute() {
  return (
    <PlaceholderScreen title="신청 관리" ticketKey="S15P31A303-206" hasBackButton={false}>
      <View style={{ width: 200 }}>
        <Button
          label="신청 기록 등록"
          size="small"
          onPress={() => router.push('/applications/new')}
        />
      </View>
    </PlaceholderScreen>
  );
}

import { StyleSheet, View } from 'react-native';

import { Button } from '@/components/Button';
import { PlaceholderScreen } from '@/components/PlaceholderScreen';
import { spacing } from '@/theme/spacing';

import { useAuth } from '../hooks/useAuth';

const ACTION_WIDTH = 180;

/**
 * 가입 직후·온보딩 미완료 로그인 직후 들어오는 온보딩 첫 화면 자리. 질문 화면은 S15P31A303-329에서 만든다.
 * '홈으로'를 누르면 온보딩 대기를 끝내 루트 레이아웃이 Home으로 옮긴다.
 */
export function OnboardingEntryScreen() {
  const { finishOnboarding } = useAuth();

  return (
    <PlaceholderScreen title="온보딩" ticketKey="S15P31A303-329" hasBackButton={false}>
      <View style={styles.action}>
        <Button label="홈으로" size="small" variant="light" onPress={finishOnboarding} />
      </View>
    </PlaceholderScreen>
  );
}

const styles = StyleSheet.create({
  action: {
    width: ACTION_WIDTH,
    marginTop: spacing[16],
  },
});

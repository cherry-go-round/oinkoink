import { StyleSheet, View } from 'react-native';

import { Button } from '@/components/Button';
import { spacing } from '@/theme/spacing';

import { useAuth } from '../hooks/useAuth';

const ACTION_WIDTH = 180;

/** 로그아웃 버튼. 누르면 로그인 정보를 지워 루트 레이아웃이 시작 화면으로 옮긴다. */
export function LogoutButton() {
  const { logout } = useAuth();

  return (
    <View style={styles.container}>
      <Button label="로그아웃" size="small" variant="light" onPress={logout} />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    width: ACTION_WIDTH,
    marginTop: spacing[16],
  },
});

import { router } from 'expo-router';
import type { ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { colors } from '@/theme/colors';
import { sizes, spacing } from '@/theme/spacing';
import { textStyles } from '@/theme/typography';

interface PlaceholderScreenProps {
  title: string;
  /** 이 화면을 채울 티켓 키. 모르면 생략 */
  ticketKey?: string;
  /** 탭 첫 화면처럼 돌아갈 곳이 없으면 false */
  hasBackButton?: boolean;
  /** 안내 문구 아래에 둘 버튼 등. 자리 화면에서도 꼭 필요한 동작만 둔다 */
  children?: ReactNode;
}

/** 아직 만들지 않은 화면의 빈 자리. 홈에서 이동만 확인할 수 있게 둔다. */
export function PlaceholderScreen({
  title,
  ticketKey,
  hasBackButton = true,
  children,
}: PlaceholderScreenProps) {
  function handleBackPress() {
    // 주소로 바로 들어온 경우(웹 새로고침 등)에는 돌아갈 화면이 없어 홈으로 보낸다.
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace('/');
    }
  }

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.header}>
        {hasBackButton ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="뒤로 가기"
            onPress={handleBackPress}
          >
            <Text style={styles.back}>‹</Text>
          </Pressable>
        ) : null}
        <Text style={styles.title}>{title}</Text>
      </View>
      <View style={styles.body}>
        <Text style={styles.message}>준비 중인 화면이에요</Text>
        {ticketKey ? <Text style={styles.ticket}>{ticketKey}</Text> : null}
        {children}
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.surface,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[12],
    height: sizes.topAppBarHeight,
    paddingHorizontal: spacing[20],
  },
  back: {
    ...textStyles.title22Bold,
    color: colors.textPrimary,
  },
  title: {
    ...textStyles.title18Bold,
    color: colors.textPrimary,
  },
  body: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing[8],
  },
  message: {
    ...textStyles.body16Bold,
    color: colors.textPrimary,
  },
  ticket: {
    ...textStyles.caption12Medium,
    color: colors.textSecondary,
  },
});

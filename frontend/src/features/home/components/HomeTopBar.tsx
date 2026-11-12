import { Image } from 'expo-image';
import { router } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';

import { Icon } from '@/components/Icon';
import { colors } from '@/theme/colors';
import { radius, sizes, spacing } from '@/theme/spacing';

/** 홈 Top App Bar(Figma 홈 확정 `1987:1842`). 어디살까 로고와 알림. 검색은 히어로 아래 검색바로 옮겼다. */
export function HomeTopBar() {
  return (
    <View style={styles.container}>
      <Image
        source={require('@/assets/images/brand/logo-wordmark.png')}
        contentFit="contain"
        style={styles.logo}
        accessibilityRole="header"
        accessibilityLabel="어디살까"
      />
      {/* 받은 알림 목록(-732). */}
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="알림"
        onPress={() => router.push('/notifications')}
        style={styles.iconButton}
      >
        <Icon name="bell" size={22} color={colors.textPrimary} />
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    height: sizes.topAppBarHeight,
    paddingLeft: spacing[20],
    paddingRight: sizes.homeTopBarRightInset,
  },
  logo: {
    width: sizes.homeLogoWidth,
    height: sizes.homeLogoHeight,
  },
  iconButton: {
    alignItems: 'center',
    justifyContent: 'center',
    width: sizes.iconButton,
    height: sizes.iconButton,
    borderRadius: radius.full,
  },
});

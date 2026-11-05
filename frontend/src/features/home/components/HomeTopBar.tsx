import { Image } from 'expo-image';
import { router } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { colors } from '@/theme/colors';
import { fineSpacing, radius, sizes, spacing } from '@/theme/spacing';
import { textStyles } from '@/theme/typography';

/** 홈 Top App Bar(`4:56` 홈 변형). 서비스 이름과 검색·알림. */
export function HomeTopBar() {
  return (
    <View style={styles.container}>
      <Text style={styles.title}>어디살까</Text>
      <View style={styles.actions}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="검색"
          onPress={() => router.push('/announcements/search')}
          style={styles.iconButton}
        >
          <Image source={require('@/assets/icons/search.svg')} style={styles.icon} />
        </Pressable>
        {/* TODO: 알림 화면이 생기면 연결한다. */}
        <Pressable accessibilityRole="button" accessibilityLabel="알림" style={styles.iconButton}>
          <Image source={require('@/assets/icons/bell.svg')} style={styles.icon} />
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    height: sizes.topAppBarHeight,
    paddingHorizontal: spacing[20],
  },
  title: {
    ...textStyles.title18Bold,
    color: colors.textAccent,
  },
  actions: {
    flexDirection: 'row',
    gap: fineSpacing[6],
  },
  iconButton: {
    alignItems: 'center',
    justifyContent: 'center',
    width: sizes.iconButton,
    height: sizes.iconButton,
    borderRadius: radius.full,
  },
  icon: {
    width: sizes.iconLarge,
    height: sizes.iconLarge,
  },
});

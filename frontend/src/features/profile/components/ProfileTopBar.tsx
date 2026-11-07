import { Image } from 'expo-image';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { colors } from '@/theme/colors';
import { radius, sizes, spacing } from '@/theme/spacing';
import { textStyles } from '@/theme/typography';

interface ProfileTopBarProps {
  title: string;
  /** 없으면 뒤로 가기를 그리지 않는다(탭 첫 화면) */
  onBackPress?: () => void;
  /** 있으면 오른쪽에 검색 아이콘을 둔다 */
  onSearchPress?: () => void;
}

/** 제목이 가운데인 상단 바(Figma `5.2/App Bar · 뒤로`). */
export function ProfileTopBar({ title, onBackPress, onSearchPress }: ProfileTopBarProps) {
  return (
    <View style={styles.container}>
      {onBackPress ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="뒤로 가기"
          onPress={onBackPress}
          style={styles.side}
        >
          <Image source={require('@/assets/icons/back.svg')} style={styles.backIcon} />
        </Pressable>
      ) : (
        <View style={styles.side} />
      )}
      <Text style={styles.title} numberOfLines={1}>
        {title}
      </Text>
      {onSearchPress ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="내 정보 검색"
          onPress={onSearchPress}
          style={styles.side}
        >
          <Image source={require('@/assets/icons/search.svg')} style={styles.backIcon} />
        </Pressable>
      ) : (
        <View style={styles.side} />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    height: sizes.topAppBarHeight,
    paddingHorizontal: spacing[12],
  },
  side: {
    alignItems: 'center',
    justifyContent: 'center',
    width: sizes.iconButton,
    height: sizes.iconButton,
    borderRadius: radius.full,
  },
  backIcon: {
    width: sizes.iconLarge,
    height: sizes.iconLarge,
  },
  title: {
    ...textStyles.body16Bold,
    color: colors.textPrimary,
  },
});

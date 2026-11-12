import { Image } from 'expo-image';
import type { ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { colors } from '@/theme/colors';
import { fineSpacing, radius, sizes, spacing } from '@/theme/spacing';
import { textStyles } from '@/theme/typography';

interface TopBarProps {
  title: string;
  onBackPress: () => void;
  /** 제목 오른쪽에 붙는 내용(쪽 번호·버튼 등) */
  children?: ReactNode;
  /** 아래 구분선. 기본은 있음. 알림 목록처럼 선 없는 화면은 false(-732) */
  hasDivider?: boolean;
}

/** 뒤로 가기 + 제목 상단 바. Figma 원문 뷰어 Top Bar(`700:704`). */
export function TopBar({ title, onBackPress, children, hasDivider = true }: TopBarProps) {
  return (
    <View style={[styles.container, hasDivider && styles.divided]}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="뒤로 가기"
        onPress={onBackPress}
        style={styles.backButton}
      >
        <Image source={require('@/assets/icons/back.svg')} style={styles.backIcon} />
      </Pressable>
      <Text style={styles.title} numberOfLines={1}>
        {title}
      </Text>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[4],
    height: sizes.topAppBarHeight,
    paddingLeft: spacing[12],
    paddingRight: spacing[16],
    backgroundColor: colors.surface,
  },
  divided: {
    borderBottomWidth: 1,
    borderColor: colors.border,
  },
  backButton: {
    alignItems: 'center',
    justifyContent: 'center',
    width: sizes.iconButton,
    height: sizes.iconButton,
    borderRadius: radius.full,
    padding: fineSpacing[6],
  },
  backIcon: {
    width: sizes.iconLarge,
    height: sizes.iconLarge,
  },
  title: {
    ...textStyles.body16Bold,
    flex: 1,
    color: colors.textPrimary,
  },
});

import { Image } from 'expo-image';
import type { ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { colors } from '@/theme/colors';
import { fineSpacing, radius, sizes, spacing } from '@/theme/spacing';
import { textStyles } from '@/theme/typography';

interface TopBarProps {
  title: string;
  onBackPress: () => void;
  /**
   * default: 원문 뷰어 Top Bar(`700:704`). 흰 바탕에 아래 선, 제목 16.
   * page: 내 정보 메뉴에서 열리는 화면(Figma 09 확정 `2149:372`). 선·바탕 없이 제목 18 남색(`hasDivider`와 관계없이 선 없음).
   */
  variant?: 'default' | 'page';
  /** 제목 오른쪽에 붙는 내용(쪽 번호·버튼 등) */
  children?: ReactNode;
  /** 아래 구분선. 기본은 있음. 알림 목록처럼 선 없는 화면은 false(-732) */
  hasDivider?: boolean;
}

/** 뒤로 가기 + 제목 상단 바. */
export function TopBar({
  title,
  onBackPress,
  variant = 'default',
  children,
  hasDivider = true,
}: TopBarProps) {
  const isPage = variant === 'page';
  return (
    <View
      style={[
        styles.container,
        hasDivider && !isPage && styles.divided,
        isPage && styles.pageContainer,
      ]}
    >
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="뒤로 가기"
        onPress={onBackPress}
        style={styles.backButton}
      >
        <Image source={require('@/assets/icons/back.svg')} style={styles.backIcon} />
      </Pressable>
      <Text style={[styles.title, isPage && styles.pageTitle]} numberOfLines={1}>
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
  // 오른쪽 아이콘 끝을 화면 여백 20에 맞춘다(홈·공고 탭 상단 바와 같은 13).
  pageContainer: {
    paddingLeft: spacing[8],
    paddingRight: sizes.homeTopBarRightInset,
    backgroundColor: 'transparent',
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
  pageTitle: {
    ...textStyles.title18Bold,
    color: colors.textAccent,
  },
});

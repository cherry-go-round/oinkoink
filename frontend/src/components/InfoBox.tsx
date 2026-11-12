import type { ReactNode } from 'react';
import { StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';

import { colors } from '@/theme/colors';
import { fineSpacing, radius, spacing } from '@/theme/spacing';
import { textStyles } from '@/theme/typography';

interface InfoBoxProps {
  /**
   * info: 하늘(color/bg/info). 확인·입력·옮기기처럼 사용자가 할 일이 있는 안내.
   * neutral: 연회색(color/bg/subtle). 읽기만 하면 되는 정보.
   * (Foundations 「안내 카드 배경색 기준」)
   */
  tone: 'info' | 'neutral';
  /** Body/14 Bold */
  title?: string;
  /** Caption/12 Regular */
  body?: string;
  /** 제목·본문 아래에 붙일 내용(링크 등) */
  children?: ReactNode;
  style?: StyleProp<ViewStyle>;
}

/** 카드 속 안내 상자(Figma Info Card `4:55`, 홈 기준 「Info Card / 할 일 안내 + 링크」). */
export function InfoBox({ tone, title, body, children, style }: InfoBoxProps) {
  return (
    <View style={[styles.container, tone === 'info' ? styles.info : styles.neutral, style]}>
      {title ? <Text style={styles.title}>{title}</Text> : null}
      {body ? <Text style={styles.body}>{body}</Text> : null}
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    alignSelf: 'stretch',
    gap: spacing[4],
    paddingHorizontal: spacing[16],
    paddingVertical: fineSpacing[14],
    borderRadius: radius[12],
  },
  info: {
    backgroundColor: colors.bgInfo,
  },
  neutral: {
    backgroundColor: colors.bgSubtle,
  },
  title: {
    ...textStyles.body14Bold,
    color: colors.textAccent,
  },
  body: {
    ...textStyles.caption12Regular,
    color: colors.textSecondary,
  },
});

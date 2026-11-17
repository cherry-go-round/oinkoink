import { StyleSheet, Text, View } from 'react-native';

import { colors } from '@/theme/colors';
import { fineSpacing, radius, spacing } from '@/theme/spacing';
import { textStyles } from '@/theme/typography';

export type BadgeTone = 'info' | 'error' | 'success' | 'neutral';

/** 톤별 바탕·글자색. 공고 상세 신청 기록 칩도 같은 색을 쓴다(-803). */
export const BADGE_TONE_COLORS: Record<BadgeTone, { background: string; text: string }> = {
  info: { background: colors.bgInfo, text: colors.textAccent },
  error: { background: colors.statusErrorBg, text: colors.statusError },
  success: { background: colors.statusSuccessBg, text: colors.statusSuccess },
  neutral: { background: colors.bgSubtle, text: colors.textSecondary },
};

interface BadgeProps {
  label: string;
  /**
   * info: 남색 글자·하늘색 바탕, error: 빨간 글자·연빨강 바탕,
   * success: 초록 글자·연초록 바탕(판정 충족), neutral: 회색 글자·연회색 바탕(해당 없음)
   */
  tone?: BadgeTone;
}

/**
 * Figma Badge(`5:27`)의 Size=Small. 공고 카드·근거 시트용 작은 배지(여백 4·10).
 * 글자는 Caption/11에서 **12**로 올렸다(-849). 11은 화면에서 가장 작은 글자였는데 판정 결과를
 * 전하는 자리라 시연에서 읽히지 않았다. 18곳이 같이 커진다. Figma 시안은 아직 11이다.
 */
export function Badge({ label, tone = 'info' }: BadgeProps) {
  const toneColors = BADGE_TONE_COLORS[tone];

  return (
    <View style={[styles.container, { backgroundColor: toneColors.background }]}>
      <Text style={[styles.label, { color: toneColors.text }]}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    alignSelf: 'flex-start',
    paddingHorizontal: fineSpacing[10],
    paddingVertical: spacing[4],
    borderRadius: radius.full,
  },
  label: {
    ...textStyles.caption12Bold,
  },
});

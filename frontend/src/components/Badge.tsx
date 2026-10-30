import { StyleSheet, Text, View } from 'react-native';

import { colors } from '@/theme/colors';
import { fineSpacing, radius, spacing } from '@/theme/spacing';
import { textStyles } from '@/theme/typography';

export type BadgeTone = 'info' | 'error';

interface BadgeProps {
  label: string;
  /** info: 남색 글자·하늘색 바탕, error: 빨간 글자·연빨강 바탕 */
  tone?: BadgeTone;
}

/** Figma Badge(`5:27`)의 Size=Small. 공고 카드용 작은 배지(Caption/11 Bold, 여백 4·10). */
export function Badge({ label, tone = 'info' }: BadgeProps) {
  const isError = tone === 'error';

  return (
    <View style={[styles.container, isError && styles.errorContainer]}>
      <Text style={[styles.label, isError && styles.errorLabel]}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    alignSelf: 'flex-start',
    paddingHorizontal: fineSpacing[10],
    paddingVertical: spacing[4],
    borderRadius: radius.full,
    backgroundColor: colors.bgInfo,
  },
  errorContainer: {
    backgroundColor: colors.statusErrorBg,
  },
  label: {
    ...textStyles.caption11Bold,
    color: colors.textAccent,
  },
  errorLabel: {
    color: colors.statusError,
  },
});

import { StyleSheet, View } from 'react-native';

import { colors } from '@/theme/colors';
import { radius, sizes, spacing } from '@/theme/spacing';

interface OnboardingProgressProps {
  step: number;
  stepCount: number;
}

/** 단계 진행 막대(Figma Onboarding Progress `1180:6513`). 지금 단계까지 남색으로 채운다. */
export function OnboardingProgress({ step, stepCount }: OnboardingProgressProps) {
  return (
    <View
      accessibilityRole="progressbar"
      accessibilityValue={{ min: 1, max: stepCount, now: step }}
      style={styles.container}
    >
      {Array.from({ length: stepCount }, (_, index) => (
        <View key={index} style={[styles.segment, index < step && styles.doneSegment]} />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    gap: spacing[4],
  },
  segment: {
    flex: 1,
    height: sizes.progressBarHeight,
    borderRadius: radius[2],
    backgroundColor: colors.border,
  },
  doneSegment: {
    backgroundColor: colors.textAccent,
  },
});

import { StyleSheet, View } from 'react-native';

import { colors } from '@/theme/colors';
import { radius, sizes, spacing } from '@/theme/spacing';

import { listProgressSegmentStates } from '../progress';

interface OnboardingProgressProps {
  step: number;
  stepCount: number;
  /** 최종 확인에서 '수정'으로 고치는 중인 단계. 아니면 null */
  editingStep?: number | null;
}

/**
 * 단계 진행 막대(Figma Onboarding Progress `1180:6585`). 지금 단계까지 남색으로 채운다.
 * 수정 중이면 전부 채우고 고치는 단계만 연파랑으로 둔다(-477 시안 B).
 */
export function OnboardingProgress({
  step,
  stepCount,
  editingStep = null,
}: OnboardingProgressProps) {
  const segmentStates = listProgressSegmentStates(step, stepCount, editingStep);

  return (
    <View
      accessibilityRole="progressbar"
      accessibilityValue={{ min: 1, max: stepCount, now: editingStep ?? step }}
      style={styles.container}
    >
      {segmentStates.map((state, index) => (
        <View
          key={index}
          style={[
            styles.segment,
            state === 'done' && styles.doneSegment,
            state === 'editing' && styles.editingSegment,
          ]}
        />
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
  // 순위·가점 막대의 '아직 확정되지 않은 칸'과 같은 연파랑. 다시 정하는 중인 단계
  editingSegment: {
    backgroundColor: colors.gaugePending,
  },
});

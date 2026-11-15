import { StyleSheet, Text, View } from 'react-native';

import { colors } from '@/theme/colors';
import { fineSpacing, radius, sizes, spacing } from '@/theme/spacing';
import { textStyles } from '@/theme/typography';
import {
  getStepIndex,
  STATUS_FLOWS,
  type HousingApplicationStatus,
  type StatusFlow,
} from '@/utils/statusFlow';

interface StatusStepsProps {
  statusFlow: StatusFlow;
  status: HousingApplicationStatus;
}

/** 진행 막대. 지난 단계까지 짙게, 지금 단계 이름은 굵게. 상태 모름이면 모두 연하게. 목록 카드와 상세가 같이 쓴다. */
export function StatusSteps({ statusFlow, status }: StatusStepsProps) {
  const isUnknown = status === 'UNKNOWN';
  const currentStepIndex = getStepIndex(statusFlow, status);
  return (
    <View style={styles.steps}>
      {STATUS_FLOWS[statusFlow].steps.map((step, index) => {
        const isReached = !isUnknown && index <= currentStepIndex;
        const isCurrent = !isUnknown && index === currentStepIndex;
        return (
          <View key={step} style={styles.step}>
            <View style={[styles.stepBar, isReached && styles.stepBarReached]} />
            <Text style={isCurrent ? styles.currentStepLabel : styles.stepLabel}>{step}</Text>
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  steps: {
    flexDirection: 'row',
    gap: spacing[4],
  },
  step: {
    flex: 1,
    gap: fineSpacing[6],
  },
  stepBar: {
    height: sizes.progressBarHeight,
    borderRadius: radius[2],
    backgroundColor: colors.border,
  },
  // 지난 단계·지금 단계 이름은 남색(Figma 진행 단계 `982:1775`, 홈 카드와 같다, -795)
  stepBarReached: {
    backgroundColor: colors.textAccent,
  },
  stepLabel: {
    ...textStyles.caption11Medium,
    textAlign: 'center',
    color: colors.textSecondary,
  },
  currentStepLabel: {
    ...textStyles.caption11Bold,
    textAlign: 'center',
    color: colors.textAccent,
  },
});

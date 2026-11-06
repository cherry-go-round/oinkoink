import { StyleSheet, Text, View } from 'react-native';

import type { EvidenceTarget } from '@/features/evidence/types';
import { colors } from '@/theme/colors';
import { fineSpacing, radius, spacing } from '@/theme/spacing';
import { textStyles } from '@/theme/typography';

import { getConditionName } from '../../labels';
import type { EligibilityCondition } from '../../types';
import { ConditionDetails } from './ConditionDetails';
import { ConditionRow } from './ConditionRow';

interface DirectCheckListProps {
  conditions: EligibilityCondition[];
  onEvidencePress: (target: EvidenceTarget) => void;
}

/** 자동 판정에서 빠져 사용자가 직접 확인할 조건 목록. 시안은 -418에서 정한다. */
export function DirectCheckList({ conditions, onEvidencePress }: DirectCheckListProps) {
  return (
    <View style={styles.container}>
      <Text style={styles.title}>신청 전에 직접 확인하세요</Text>
      <View style={styles.list}>
        {conditions.map((condition) => (
          <ConditionRow
            key={condition.conditionId}
            name={getConditionName(condition)}
            trailing={null}
            details={<ConditionDetails condition={condition} onEvidencePress={onEvidencePress} />}
          />
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: spacing[8],
  },
  title: {
    ...textStyles.caption12Bold,
    color: colors.textSecondary,
  },
  list: {
    paddingVertical: fineSpacing[2],
    paddingHorizontal: fineSpacing[14],
    borderRadius: radius[14],
    backgroundColor: colors.bgSubtle,
  },
});

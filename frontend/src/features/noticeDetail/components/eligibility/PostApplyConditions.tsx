import { StyleSheet, Text, View } from 'react-native';

import { colors } from '@/theme/colors';
import { fineSpacing, radius, spacing } from '@/theme/spacing';
import { textStyles } from '@/theme/typography';

import type { PostApplyCondition } from '../../types';

interface PostApplyConditionsProps {
  conditions: PostApplyCondition[];
}

/**
 * 계약까지 지켜야 할 조건(Figma `760:1116` 아래 섹션). 판정 결과에는 넣지 않는 조건이라 따로 보여 준다.
 * 원문(`sourceLabel`)을 그대로 쓴다.
 */
export function PostApplyConditions({ conditions }: PostApplyConditionsProps) {
  if (conditions.length === 0) {
    return null;
  }

  return (
    <View style={styles.container}>
      <View style={styles.heading}>
        <Text style={styles.title}>계약까지 지켜야 해요</Text>
        <Text style={styles.description}>당첨돼도 지키지 않으면 계약할 수 없어요.</Text>
      </View>
      <View style={styles.list}>
        {conditions.map((condition) => (
          <Text key={condition.conditionId} style={styles.row}>
            {condition.sourceLabel}
          </Text>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: spacing[12],
  },
  heading: {
    gap: fineSpacing[2],
  },
  title: {
    ...textStyles.title18Bold,
    color: colors.textPrimary,
  },
  description: {
    ...textStyles.caption12Regular,
    color: colors.textSecondary,
  },
  list: {
    paddingVertical: fineSpacing[2],
    paddingHorizontal: fineSpacing[14],
    borderRadius: radius[12],
    backgroundColor: colors.bgSubtle,
  },
  row: {
    ...textStyles.body14Medium,
    paddingVertical: spacing[12],
    color: colors.textPrimary,
  },
});

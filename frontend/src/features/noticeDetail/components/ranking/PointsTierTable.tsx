import { StyleSheet, Text, View } from 'react-native';

import { colors } from '@/theme/colors';
import { fineSpacing, radius, spacing } from '@/theme/spacing';
import { textStyles } from '@/theme/typography';

import type { PointsTier } from '../../pointsDisplay';

interface PointsTierTableProps {
  tiers: PointsTier[];
}

/**
 * 가점 항목을 펼쳤을 때 보여 주는 배점 표(Figma `2932:13`). 왼쪽이 구간, 오른쪽이 점수다.
 * 내 구간 줄만 바탕과 글자를 진하게 해, 한 칸 더 채우면 몇 점이 오르는지 같이 읽히게 한다.
 * 내 구간을 하나로 정할 수 없으면(아직 점수 전·같은 점수 구간이 둘) 아무 줄도 강조하지 않는다.
 */
export function PointsTierTable({ tiers }: PointsTierTableProps) {
  if (tiers.length === 0) {
    return null;
  }

  return (
    <View style={styles.table}>
      {tiers.map((tier) => (
        <View key={tier.key} style={[styles.row, tier.isActive && styles.activeRow]}>
          <Text style={[styles.label, tier.isActive && styles.activeText]}>{tier.label}</Text>
          <Text style={[styles.points, tier.isActive && styles.activeText]}>{tier.pointsText}</Text>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  // 목록 바탕(bgSubtle) 위에 올라가 흰색이다.
  table: {
    borderRadius: radius[8],
    backgroundColor: colors.surface,
    overflow: 'hidden',
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[8],
    paddingVertical: fineSpacing[9],
    paddingHorizontal: spacing[12],
  },
  activeRow: {
    backgroundColor: colors.bgInfo,
  },
  // 구간은 Medium, 내 구간만 Bold다. 굵기로 「다른 구간」과 「내 것」을 가른다(-849).
  label: {
    ...textStyles.caption12Medium,
    flex: 1,
    color: colors.textSecondary,
  },
  points: {
    ...textStyles.caption12Medium,
    color: colors.textSecondary,
  },
  activeText: {
    ...textStyles.caption12Bold,
    color: colors.textAccent,
  },
});

import { StyleSheet, Text, View } from 'react-native';

import { colors } from '@/theme/colors';
import { radius, spacing } from '@/theme/spacing';
import { textStyles } from '@/theme/typography';

import type { HousingUnitDetail } from '../../types';

interface SupplyInfoCardProps {
  rows: HousingUnitDetail['supplyInfo'];
}

/** 공급 정보 카드(Figma `396:285` 아래쪽): 공급유형 · 거주기간 · 입주 예정 등 이름-값 줄. */
export function SupplyInfoCard({ rows }: SupplyInfoCardProps) {
  return (
    <View style={styles.card}>
      <Text style={styles.title}>공급 정보</Text>
      <View style={styles.rows}>
        {rows.map((row) => (
          <View key={row.label} style={styles.row}>
            <Text style={styles.label}>{row.label}</Text>
            <Text style={styles.value}>{row.value}</Text>
          </View>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    gap: spacing[12],
    padding: spacing[16],
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius[16],
    backgroundColor: colors.surface,
  },
  title: {
    ...textStyles.body16Bold,
    color: colors.textPrimary,
  },
  rows: {
    gap: spacing[8],
  },
  row: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: spacing[16],
  },
  label: {
    ...textStyles.caption12Regular,
    color: colors.textSecondary,
  },
  value: {
    ...textStyles.caption12Bold,
    flexShrink: 1,
    textAlign: 'right',
    color: colors.textPrimary,
  },
});

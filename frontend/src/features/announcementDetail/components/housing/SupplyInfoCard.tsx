import { StyleSheet, Text, View } from 'react-native';

import { colors } from '@/theme/colors';
import { spacing } from '@/theme/spacing';
import { textStyles } from '@/theme/typography';

export interface SupplyInfoRow {
  label: string;
  value: string;
}

interface SupplyInfoCardProps {
  rows: SupplyInfoRow[];
}

/**
 * 공급 정보(Figma 주택 상세 확정 `2167:5283`): 공급유형 · 최대 거주기간 · 입주 예정 · 전체 모집호수 이름-값 줄.
 * 카드 없이 섹션으로 두고, 값은 화면이 실서버에 있는 것만 넘긴다.
 */
export function SupplyInfoCard({ rows }: SupplyInfoCardProps) {
  return (
    <View style={styles.section}>
      <Text style={styles.title}>공급 정보</Text>
      {rows.map((row) => (
        <View key={row.label} style={styles.row}>
          <Text style={styles.label}>{row.label}</Text>
          <Text style={styles.value}>{row.value}</Text>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  section: {
    gap: spacing[12],
  },
  title: {
    ...textStyles.title18Bold,
    color: colors.textPrimary,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing[16],
  },
  label: {
    ...textStyles.body14Regular,
    color: colors.textSecondary,
  },
  value: {
    ...textStyles.body14Medium,
    flex: 1,
    textAlign: 'right',
    color: colors.textPrimary,
  },
});

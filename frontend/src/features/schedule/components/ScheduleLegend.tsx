import { StyleSheet, Text, View } from 'react-native';

import { colors } from '@/theme/colors';
import { fineSpacing, radius, sizes, spacing } from '@/theme/spacing';
import { textStyles } from '@/theme/typography';

const LEGEND_ITEMS = [
  { label: '내 신청 일정', color: colors.scheduleMine },
  { label: '관심 지역 공고 접수', color: colors.scheduleInterest },
];

/** 달력 아래 범례(Figma 07 `1699:3128` 범례). */
export function ScheduleLegend() {
  return (
    <View style={styles.container}>
      {LEGEND_ITEMS.map((item) => (
        <View key={item.label} style={styles.item}>
          <View style={[styles.swatch, { backgroundColor: item.color }]} />
          <Text style={styles.label}>{item.label}</Text>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    gap: fineSpacing[14],
    paddingTop: fineSpacing[10],
    paddingBottom: spacing[12],
    paddingHorizontal: spacing[20],
    borderTopWidth: 1,
    borderColor: colors.scheduleInterest,
  },
  item: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: fineSpacing[5],
  },
  swatch: {
    width: sizes.legendSwatchWidth,
    height: sizes.legendSwatchHeight,
    borderRadius: radius[2],
  },
  label: {
    ...textStyles.caption12Medium,
    color: colors.textSecondary,
  },
});

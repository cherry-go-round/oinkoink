import { StyleSheet, Text, View } from 'react-native';

import { colors } from '@/theme/colors';
import { radius, sizes, spacing } from '@/theme/spacing';
import { textStyles } from '@/theme/typography';

// 「내 신청」 먼저(11/11 확정 C5안 -670). 칸은 막대 바탕색이다.
const LEGEND_ITEMS = [
  { label: '내 신청', color: colors.scheduleMine },
  { label: '관심 지역 공고', color: colors.scheduleInterest },
];

/** 달력 아래 왼쪽 범례(Figma 「최종 후보」 C5안 일정 탭 `범례`). */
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
    gap: spacing[12],
    paddingTop: spacing[4],
    paddingHorizontal: spacing[16],
  },
  item: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[4],
  },
  swatch: {
    width: sizes.legendSwatchWidth,
    height: sizes.legendSwatchHeight,
    borderRadius: radius[3],
  },
  label: {
    ...textStyles.caption12Regular,
    color: colors.textSecondary,
  },
});

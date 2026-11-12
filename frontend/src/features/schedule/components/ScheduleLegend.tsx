import { StyleSheet, Text, View } from 'react-native';

import { colors } from '@/theme/colors';
import { radius, sizes, spacing } from '@/theme/spacing';
import { textStyles } from '@/theme/typography';

// 「내 신청」 먼저(11/11 확정 C5안 -670). 칸은 막대 바탕색이다.
const LEGEND_ITEMS = [
  { label: '내 신청', color: colors.scheduleMine },
  { label: '관심 지역 공고', color: colors.scheduleInterest },
];

/**
 * 달력 바로 아래 오른쪽 범례(Figma 07 「11/12 일정 다듬기 시안」 L4-1, -716).
 * 월 달력의 막대를 설명해 네모로 그린다. 홈 범례(`home/components/ScheduleLegend`)는
 * 주간 달력 날짜 밑 점을 설명하는 동그라미라 따로 둔다(-724).
 */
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
    justifyContent: 'flex-end',
    gap: spacing[12],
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

import { StyleSheet, Text, View } from 'react-native';

import { colors } from '@/theme/colors';
import { radius, sizes, spacing } from '@/theme/spacing';
import { textStyles } from '@/theme/typography';

const LEGEND_ITEMS = [
  { label: '내 신청', color: colors.scheduleMineDot },
  { label: '관심 지역 공고', color: colors.scheduleInterestDot },
] as const;

/** 홈 「공고 일정」 제목 줄 오른쪽 범례(Figma 「최종 후보」 H1). 날짜 아래 점과 떨어뜨려 둔다. */
export function ScheduleLegend() {
  return (
    <View style={styles.container}>
      {LEGEND_ITEMS.map((item) => (
        <View key={item.label} style={styles.item}>
          <View style={[styles.dot, { backgroundColor: item.color }]} />
          <Text style={styles.label}>{item.label}</Text>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[12],
  },
  item: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[4],
  },
  dot: {
    width: sizes.scheduleLegendDot,
    height: sizes.scheduleLegendDot,
    borderRadius: radius.full,
  },
  label: {
    ...textStyles.caption12Regular,
    color: colors.textSecondary,
  },
});

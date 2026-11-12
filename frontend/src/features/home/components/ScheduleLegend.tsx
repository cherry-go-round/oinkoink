import { StyleSheet, Text, View } from 'react-native';

import { colors } from '@/theme/colors';
import { radius, sizes, spacing } from '@/theme/spacing';
import { textStyles } from '@/theme/typography';

const LEGEND_ITEMS = [
  { label: '내 신청', color: colors.scheduleMineDot },
  { label: '관심 지역 공고', color: colors.scheduleInterestDot },
] as const;

/**
 * 홈 「공고 일정」 범례. 날짜 밑 점 바로 아래 오른쪽, 고른 날 목록 위 구분선 위에 둔다(11/11 확정).
 * 주간 달력의 날짜 밑 점을 설명해 동그라미로 그린다. 일정 탭 범례(`schedule/components/ScheduleLegend`)는
 * 월 달력 막대를 설명하는 네모라 따로 둔다(-724).
 */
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

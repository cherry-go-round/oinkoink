import { router } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { colors } from '@/theme/colors';
import { fineSpacing, radius, sizes, spacing } from '@/theme/spacing';
import { textStyles } from '@/theme/typography';

import type { AnnouncementSummary } from '../types';

interface AnnouncementSummaryStatsProps {
  summary: AnnouncementSummary;
}

/** 내게 맞는 공고 3칸. 접수 전·접수 중은 공고 목록을 그 조건으로 연다. 공급계획은 읽기 전용. */
export function AnnouncementSummaryStats({ summary }: AnnouncementSummaryStatsProps) {
  function handleStatusPress(status: 'beforeReceipt' | 'receiving') {
    router.push({ pathname: '/announcements', params: { status } });
  }

  return (
    <View style={styles.container}>
      <Pressable
        accessibilityRole="link"
        onPress={() => handleStatusPress('beforeReceipt')}
        style={styles.stat}
      >
        <Text style={styles.label}>접수 전</Text>
        <Text style={styles.count}>{summary.beforeReceiptCount}건</Text>
      </Pressable>
      <Pressable
        accessibilityRole="link"
        onPress={() => handleStatusPress('receiving')}
        style={styles.stat}
      >
        <Text style={styles.label}>접수 중</Text>
        <Text style={styles.count}>{summary.receivingCount}건</Text>
      </Pressable>
      <View style={styles.stat}>
        <Text style={styles.label}>공급계획</Text>
        <Text style={styles.count}>{summary.supplyPlanCount}건</Text>
        <Text style={styles.caption}>{summary.supplyPlanBaseMonth}월 기준</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    gap: spacing[8],
  },
  stat: {
    flex: 1,
    alignItems: 'center',
    gap: fineSpacing[2],
    height: sizes.announcementStatHeight,
    paddingVertical: spacing[8],
    paddingHorizontal: fineSpacing[10],
    borderRadius: radius[14],
    backgroundColor: colors.bgInfo,
  },
  label: {
    ...textStyles.body14Medium,
    color: colors.textSecondary,
  },
  count: {
    ...textStyles.title22Bold,
    color: colors.textAccent,
  },
  caption: {
    ...textStyles.caption11Medium,
    color: colors.textSecondary,
  },
});

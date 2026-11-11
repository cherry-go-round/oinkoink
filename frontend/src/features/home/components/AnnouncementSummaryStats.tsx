import { router } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import type { AnnouncementStatusTab } from '@/features/announcements/types';
import { colors } from '@/theme/colors';
import { fineSpacing, radius, sizes, spacing } from '@/theme/spacing';
import { textStyles } from '@/theme/typography';

import type { AnnouncementSummary } from '../types';

interface AnnouncementSummaryStatsProps {
  summary: AnnouncementSummary;
}

/** 내게 맞는 공고 세 칸(A20, Figma `Summary · 접수 마감` 등). 누르면 공고 목록을 그 접수 상태로 연다. */
export function AnnouncementSummaryStats({ summary }: AnnouncementSummaryStatsProps) {
  function handleStatusPress(status: AnnouncementStatusTab) {
    router.push({ pathname: '/announcements', params: { status } });
  }

  return (
    <View style={styles.container}>
      <SummaryStat
        label="접수 전"
        count={summary.upcomingCount}
        onPress={() => handleStatusPress('beforeReceipt')}
      />
      <SummaryStat
        label="접수 중"
        count={summary.openCount}
        onPress={() => handleStatusPress('receiving')}
      />
      {/* 마감 후 30일 안의 공고만 센다(A20 closedCount). */}
      <SummaryStat
        label="접수 마감"
        count={summary.closedCount}
        caption="최근 30일"
        onPress={() => handleStatusPress('closed')}
      />
    </View>
  );
}

interface SummaryStatProps {
  label: string;
  count: number;
  /** 건수 아래 작은 설명 */
  caption?: string;
  onPress: () => void;
}

function SummaryStat({ label, count, caption, onPress }: SummaryStatProps) {
  return (
    <Pressable
      accessibilityRole="link"
      accessibilityLabel={`${label}, ${count}건${caption ? `, ${caption}` : ''}`}
      onPress={onPress}
      style={styles.stat}
    >
      <Text style={styles.label}>{label}</Text>
      <Text style={styles.count}>{count}건</Text>
      {caption && <Text style={styles.caption}>{caption}</Text>}
    </Pressable>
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
    borderRadius: radius[12],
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

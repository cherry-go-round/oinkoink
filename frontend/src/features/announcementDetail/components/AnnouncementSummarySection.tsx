import { StyleSheet, Text, View } from 'react-native';

import { colors } from '@/theme/colors';
import { fineSpacing, radius, sizes, spacing } from '@/theme/spacing';
import { textStyles } from '@/theme/typography';

import type { AnnouncementSummary } from '../types';

interface AnnouncementSummarySectionProps {
  summary: AnnouncementSummary;
}

/** 공고 상단 요약: 접수 상태·마감, 공고명, 기관·유형·호수, 접수일. Figma `760:1116` 상단. */
export function AnnouncementSummarySection({ summary }: AnnouncementSummarySectionProps) {
  const metaItems = [
    summary.agencyName,
    summary.supplyTypeName,
    summary.totalHouseCount !== null ? `총 ${summary.totalHouseCount.toLocaleString()}호` : null,
  ].filter((item): item is string => item !== null);

  return (
    <View style={styles.container}>
      <View style={styles.statusRow}>
        <View style={styles.statusDot} />
        <Text style={styles.statusLabel}>{summary.receiptStatusLabel}</Text>
        {summary.deadlineLabel ? (
          <Text style={styles.deadlineLabel}>{` · ${summary.deadlineLabel}`}</Text>
        ) : null}
      </View>
      {/* iOS는 기본값이면 한글 단어 가운데서 줄을 바꾼다. */}
      <Text style={styles.title} lineBreakStrategyIOS="hangul-word">
        {summary.title}
      </Text>
      <Text style={styles.meta}>{metaItems.join(' · ')}</Text>
      <Text style={styles.meta}>
        {`접수일  ${summary.receiptStartAt} ~ ${summary.receiptEndAt}`}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: fineSpacing[6],
    paddingHorizontal: spacing[20],
    paddingTop: spacing[8],
    paddingBottom: spacing[16],
  },
  statusRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: fineSpacing[6],
  },
  statusDot: {
    width: sizes.receiptStatusDot,
    height: sizes.receiptStatusDot,
    borderRadius: radius.full,
    backgroundColor: colors.textAccent,
  },
  statusLabel: {
    ...textStyles.caption12Bold,
    color: colors.textAccent,
  },
  deadlineLabel: {
    ...textStyles.caption12Bold,
    color: colors.statusError,
  },
  title: {
    ...textStyles.title22Bold,
    color: colors.textPrimary,
  },
  meta: {
    ...textStyles.caption12Regular,
    color: colors.textSecondary,
  },
});

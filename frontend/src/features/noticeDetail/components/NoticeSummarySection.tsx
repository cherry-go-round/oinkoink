import type { ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { getAsOfDate } from '@/utils/date';
import { getReceiptBadge, getReceiptLine } from '@/features/notice/receipt';
import type { NoticeBadge, ReceiptStatus } from '@/features/notice/types';
import { colors } from '@/theme/colors';
import { fineSpacing, radius, sizes, spacing } from '@/theme/spacing';
import { textStyles } from '@/theme/typography';

import type { NoticeSummaryResponse } from '../types';

interface NoticeSummarySectionProps {
  summary: NoticeSummaryResponse;
  /** 상태 줄 오른쪽 끝. 신청 기록 칩(-803)을 둔다 */
  statusTrailing?: ReactNode;
}

const RECEIPT_STATUS_LABELS: Record<ReceiptStatus, string> = {
  UPCOMING: '접수 전',
  OPEN: '접수 중',
  CLOSED: '접수 마감',
};

/** 상태 옆 마감·시작 문구. 목록 카드 배지와 같은 계산(서버 `asOf` 기준)이다. */
function getDeadlineText(badge: NoticeBadge | null): string | null {
  switch (badge?.kind) {
    case 'receiptStartsIn':
      return `접수 시작 D-${badge.days}`;
    case 'receiptStartsTomorrow':
      return '내일 접수 시작';
    case 'closesIn':
      return `마감 D-${badge.days}`;
    case 'closesToday':
      return badge.time ? `오늘 ${badge.time} 마감` : '오늘 마감';
    default:
      return null;
  }
}

/**
 * 공고 상단 요약(A14): 접수 상태·마감, 공고명, 기관·유형·호수, 접수일. Figma `760:1116` 상단.
 * 취소된 공고는 상태 자리에 「공고 취소」만 보여 준다. 상태 줄 오른쪽 끝에 신청 기록 칩이 온다(-803).
 */
export function NoticeSummarySection({ summary, statusTrailing }: NoticeSummarySectionProps) {
  const metaItems = [
    summary.agency,
    summary.supplyTypeName,
    summary.totalUnits !== null ? `총 ${summary.totalUnits.toLocaleString()}호` : null,
  ].filter((item): item is string => item !== null);
  const statusLabel = summary.canceled
    ? '공고 취소'
    : RECEIPT_STATUS_LABELS[summary.receipt.status];
  const deadlineText = summary.canceled
    ? null
    : getDeadlineText(getReceiptBadge(summary.receipt, getAsOfDate(summary.asOf)));

  return (
    <View style={styles.container}>
      <View style={styles.statusRow}>
        <View style={[styles.statusDot, summary.canceled && styles.statusDotCanceled]} />
        <Text style={[styles.statusLabel, summary.canceled && styles.statusLabelCanceled]}>
          {statusLabel}
        </Text>
        {deadlineText ? <Text style={styles.deadlineLabel}>{` · ${deadlineText}`}</Text> : null}
        {statusTrailing ? <View style={styles.statusTrailing}>{statusTrailing}</View> : null}
      </View>
      {/* iOS는 기본값이면 한글 단어 가운데서 줄을 바꾼다. */}
      <Text style={styles.title} lineBreakStrategyIOS="hangul-word">
        {summary.title}
      </Text>
      <Text style={styles.meta}>{metaItems.join(' · ')}</Text>
      <Text style={styles.meta}>{getReceiptLine(summary.receipt)}</Text>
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
  statusDotCanceled: {
    backgroundColor: colors.statusError,
  },
  statusLabel: {
    ...textStyles.caption12Bold,
    color: colors.textAccent,
  },
  statusLabelCanceled: {
    color: colors.statusError,
  },
  deadlineLabel: {
    ...textStyles.caption12Bold,
    color: colors.statusError,
  },
  statusTrailing: {
    marginLeft: 'auto',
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

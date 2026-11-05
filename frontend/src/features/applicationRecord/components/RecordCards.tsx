import { LinearGradient } from 'expo-linear-gradient';
import { StyleSheet, Text, View } from 'react-native';

import { colors } from '@/theme/colors';
import { radius, spacing } from '@/theme/spacing';
import { textStyles } from '@/theme/typography';

interface NoticeSummaryCardProps {
  title: string;
  subtitle: string;
  /** info: ④ 확인 화면의 하늘색 카드, subtle: ② 연회색 카드 */
  variant?: 'info' | 'subtle';
}

/** ②·④ 맨 위 공고 카드. */
export function NoticeSummaryCard({ title, subtitle, variant = 'subtle' }: NoticeSummaryCardProps) {
  return (
    <View style={[styles.summary, variant === 'info' && styles.summaryInfo]}>
      <Text style={styles.summaryTitle}>{title}</Text>
      <Text style={styles.summarySubtitle}>{subtitle}</Text>
    </View>
  );
}

interface SummaryRowProps {
  label: string;
  value: string;
}

/** ④ 확인 행. */
export function SummaryRow({ label, value }: SummaryRowProps) {
  return (
    <View style={styles.row}>
      <Text style={styles.rowLabel}>{label}</Text>
      <Text style={styles.rowValue}>{value}</Text>
    </View>
  );
}

interface GuideCardProps {
  title: string;
  description: string;
}

/** 연회색 안내 카드(직접 입력 안내). */
export function GuideCard({ title, description }: GuideCardProps) {
  return (
    <View style={styles.guide}>
      <Text style={styles.guideTitle}>{title}</Text>
      <Text style={styles.guideDescription}>{description}</Text>
    </View>
  );
}

/** ④ 중복신청 고정 문구. 진행 중 기록이 있을 때만 보인다. */
export function DuplicateNoticeCard() {
  return (
    <LinearGradient
      colors={[colors.bgInfo, colors.blush]}
      start={{ x: 0, y: 0.5 }}
      end={{ x: 1, y: 0.5 }}
      style={styles.guide}
    >
      <Text style={styles.guideTitle}>중복신청 유의사항</Text>
      <Text style={styles.guideDescription}>
        다른 신청에 영향을 줄 수 있으니 공고의 중복신청 조항을 확인해 주세요.
      </Text>
    </LinearGradient>
  );
}

const styles = StyleSheet.create({
  summary: {
    gap: spacing[4],
    padding: spacing[16],
    borderRadius: radius[16],
    backgroundColor: colors.bgSubtle,
  },
  summaryInfo: {
    backgroundColor: colors.bgInfo,
  },
  summaryTitle: {
    ...textStyles.body16Bold,
    color: colors.textPrimary,
  },
  summarySubtitle: {
    ...textStyles.caption12Regular,
    color: colors.textSecondary,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing[12],
    padding: spacing[16],
    borderRadius: radius[12],
    backgroundColor: colors.bgSubtle,
  },
  rowLabel: {
    ...textStyles.body14Regular,
    color: colors.textSecondary,
  },
  rowValue: {
    ...textStyles.caption12Bold,
    flexShrink: 1,
    color: colors.textAccent,
    textAlign: 'right',
  },
  guide: {
    gap: spacing[4],
    padding: spacing[16],
    borderRadius: radius[12],
    backgroundColor: colors.bgSubtle,
  },
  guideTitle: {
    ...textStyles.body14Bold,
    color: colors.textPrimary,
  },
  guideDescription: {
    ...textStyles.caption12Regular,
    color: colors.textSecondary,
  },
});

import { Image } from 'expo-image';
import { StyleSheet, Text, View } from 'react-native';

import { colors } from '@/theme/colors';
import { fineSpacing, radius, sizes, spacing } from '@/theme/spacing';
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

/**
 * ④ 중복신청 안내 한 줄. 진행 중 기록이 있을 때만 보인다. 신청 관리 카드 안내 바(`MultipleApplicationNoticeBar`)와
 * 같은 모양(연한 붉은 바 + 빨간 삼각형)이다. 등록 전에는 공고별 계산 문구가 없어 고정 문구이고 누를 곳이 없다(-842).
 */
export function DuplicateNoticeLine() {
  return (
    <View style={styles.noticeLine}>
      <Image
        source={require('@/assets/icons/alert-triangle-filled.svg')}
        style={styles.alertIcon}
        accessible={false}
      />
      <Text style={styles.noticeLineText}>공고의 중복신청 조항을 꼭 확인해 주세요</Text>
    </View>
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
  noticeLine: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: fineSpacing[6],
    padding: spacing[12],
    borderRadius: radius[12],
    backgroundColor: colors.statusErrorBg,
  },
  alertIcon: {
    width: sizes.alertIcon,
    height: sizes.alertIcon,
  },
  noticeLineText: {
    ...textStyles.body14Medium,
    flex: 1,
    color: colors.textPrimary,
  },
});

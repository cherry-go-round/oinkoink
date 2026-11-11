import { router } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Badge, type BadgeTone } from '@/components/Badge';
import { colors } from '@/theme/colors';
import { radius, spacing } from '@/theme/spacing';
import { textStyles } from '@/theme/typography';

import type { ApplicationListItem, ClosedReason } from '../types';
import { AgencyLogo } from './AgencyLogo';
import { HouseViewLink } from './HouseViewLink';

const CLOSED_BADGES: Record<ClosedReason, { label: string; tone: BadgeTone }> = {
  NOT_SELECTED: { label: '미선정', tone: 'neutral' },
  WITHDRAWN: { label: '취소·포기', tone: 'neutral' },
  OTHER: { label: '종료', tone: 'neutral' },
};

/** 종료 배지. 사유가 없으면 계약 완료로 끝난 기록이다. 종료 카드와 과거 신청 상세가 같이 쓴다. */
export function getClosedBadge(reason: ClosedReason | null): { label: string; tone: BadgeTone } {
  return reason ? CLOSED_BADGES[reason] : { label: '계약 완료', tone: 'success' };
}

interface ClosedApplicationCardProps {
  application: ApplicationListItem;
}

/**
 * 신청 관리 종료 카드(Figma 07 `983:1731`). 공고명·결과 배지·경로만 보인다.
 * 11/08 결정: 「…로 기록」 줄과 계약 완료 진행 막대는 넣지 않는다.
 */
export function ClosedApplicationCard({ application }: ClosedApplicationCardProps) {
  const badge = getClosedBadge(application.closedReason);

  function openDetail() {
    router.push(`/applications/${application.id}`);
  }

  // 카드 어디를 눌러도 과거 신청 상세로 간다. 진행 중 카드와 같이 공고명을 링크로 둔다.
  return (
    <Pressable accessible={false} onPress={openDetail} style={styles.container}>
      <View style={styles.titleRow}>
        <AgencyLogo agency={application.agency} />
        <Text
          accessibilityRole="link"
          accessibilityHint="과거 신청 상세로 이동"
          onPress={openDetail}
          style={styles.title}
          numberOfLines={1}
        >
          {application.title}
        </Text>
        <Badge label={badge.label} tone={badge.tone} />
      </View>
      <Text style={styles.summary}>{application.summary}</Text>
      {application.announcementId !== null && application.house !== null && (
        <HouseViewLink noticeId={application.announcementId} house={application.house} />
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: spacing[12],
    padding: spacing[16],
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius[16],
    backgroundColor: colors.surface,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[8],
  },
  title: {
    ...textStyles.body16Bold,
    flex: 1,
    color: colors.textPrimary,
  },
  summary: {
    ...textStyles.caption12Regular,
    color: colors.textSecondary,
  },
});

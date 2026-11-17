import { router } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Badge, type BadgeTone } from '@/components/Badge';
import { cardShadow, colors } from '@/theme/colors';
import { radius, spacing } from '@/theme/spacing';
import { textStyles } from '@/theme/typography';

import { getHouseText } from '../cardText';
import type { ApplicationListItem, ClosedReason } from '../types';
import { AgencyLogo } from './AgencyLogo';

const CLOSED_BADGES: Record<ClosedReason, { label: string; tone: BadgeTone }> = {
  NOT_SELECTED: { label: '미선정', tone: 'neutral' },
  WITHDRAWN: { label: '취소·포기', tone: 'neutral' },
  OTHER: { label: '종료', tone: 'neutral' },
};

/** 종료 배지. 사유가 없으면 계약 완료로 끝난 기록이다. */
export function getClosedBadge(reason: ClosedReason | null): { label: string; tone: BadgeTone } {
  return reason ? CLOSED_BADGES[reason] : { label: '계약 완료', tone: 'success' };
}

interface ClosedApplicationCardProps {
  application: ApplicationListItem;
}

/**
 * 신청 관리 종료 카드(Figma 08 세 탭 확정 `2555:3653`, -795). 공고명·결과 배지 / 주택·유형 줄. ⋮는 두지 않는다(11/15 A안).
 * 「…로 기록」 줄과 계약 완료 진행 막대는 넣지 않는다(11/08).
 * 카드를 누르면 공고 상세로 가고, 진행 단계 바꾸기·삭제는 공고 상세 기록 칩에서 한다(Figma 08 종료 탭 확정 주석 ①, -803).
 * 공고를 연결하지 않은 직접 입력 기록은 갈 공고가 없어 눌러도 아무 일이 없고 눌림 표시도 없다(-821).
 */
export function ClosedApplicationCard({ application }: ClosedApplicationCardProps) {
  const badge = getClosedBadge(application.closedReason);

  const noticeId = application.noticeId;
  const openNotice =
    noticeId === null
      ? undefined
      : () => router.push({ pathname: '/announcements/[id]', params: { id: noticeId } });

  // 카드 어디를 눌러도 공고 상세로 간다. 진행 중 카드와 같이 공고명을 링크로 둔다.
  return (
    <Pressable
      accessible={false}
      disabled={openNotice === undefined}
      onPress={openNotice}
      style={styles.container}
    >
      <View style={styles.titleRow}>
        <AgencyLogo agency={application.agency} />
        <Text
          accessibilityRole={openNotice ? 'link' : undefined}
          accessibilityHint={openNotice ? '공고 상세로 이동' : undefined}
          onPress={openNotice}
          style={styles.title}
          numberOfLines={1}
        >
          {application.title}
        </Text>
        <Badge label={badge.label} tone={badge.tone} />
      </View>
      <View style={styles.info}>
        {application.house !== null && (
          <Text style={styles.house} numberOfLines={1}>
            {getHouseText(application.house.houseType)}
          </Text>
        )}
        {application.summary !== '' && <Text style={styles.summary}>{application.summary}</Text>}
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: spacing[12],
    padding: spacing[16],
    borderRadius: radius[20],
    backgroundColor: colors.surface,
    boxShadow: cardShadow,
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
  info: {
    gap: spacing[4],
  },
  house: {
    ...textStyles.body14Medium,
    color: colors.textPrimary,
  },
  summary: {
    ...textStyles.caption12Regular,
    color: colors.textSecondary,
  },
});

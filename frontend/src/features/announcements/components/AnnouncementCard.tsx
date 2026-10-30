import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Badge, type BadgeTone } from '@/components/Badge';
import { colors } from '@/theme/colors';
import { radius, spacing } from '@/theme/spacing';
import { textStyles } from '@/theme/typography';
import type { DateKey } from '@/utils/date';

import type { AnnouncementBadge, AnnouncementListItem, ReceiptSchedule } from '../types';

/** 마감 D-n을 빨간 배지로 바꾸는 기준. Figma 배지 모음(10/28 결정)은 D-2부터 강조한다. */
const CLOSING_SOON_DAYS = 2;

interface AnnouncementCardProps {
  announcement: AnnouncementListItem;
  onPress: (announcementId: string) => void;
}

/**
 * 공고 카드(Figma Notice Card `354:279`).
 * 단지 이미지·모집호수·조회수·스크랩은 데이터가 없거나 보류라 그리지 않는다.
 */
export function AnnouncementCard({ announcement, onPress }: AnnouncementCardProps) {
  return (
    <Pressable
      accessibilityRole="link"
      onPress={() => onPress(announcement.id)}
      style={({ pressed }) => [styles.container, pressed && styles.pressed]}
    >
      <View style={styles.text}>
        <Text style={styles.title}>{announcement.title}</Text>
        <Text style={styles.meta}>{`${announcement.agency} · ${announcement.regionSummary}`}</Text>
      </View>
      <Text style={styles.schedule}>{formatReceiptSchedule(announcement.receiptSchedule)}</Text>
      {announcement.badges.length > 0 && (
        <View style={styles.badges}>
          {announcement.badges.map((badge) => (
            <Badge key={badge.kind} {...getBadgeProps(badge)} />
          ))}
        </View>
      )}
    </Pressable>
  );
}

function formatDate(dateKey: DateKey): string {
  return dateKey.replaceAll('-', '.');
}

function formatReceiptSchedule(schedule: ReceiptSchedule): string {
  switch (schedule.kind) {
    case 'period':
      return `접수일 ${formatDate(schedule.startDate)} ~ ${formatDate(schedule.endDate)}`;
    case 'variesByType':
      return '유형별 접수일 상이';
    case 'toBeAnnounced':
      return '접수일 추후 공지';
    case 'individualNotice':
      return '접수일 개별 안내';
    case 'unknown':
      return '일정 확인 필요';
  }
}

function getBadgeProps(badge: AnnouncementBadge): { label: string; tone: BadgeTone } {
  switch (badge.kind) {
    case 'receiptStartsIn':
      return { label: `접수 시작 D-${badge.days}`, tone: 'info' };
    case 'receiptStartsTomorrow':
      return { label: '내일 접수 시작!', tone: 'info' };
    case 'closesIn':
      return {
        label: `마감 D-${badge.days}`,
        tone: badge.days <= CLOSING_SOON_DAYS ? 'error' : 'info',
      };
    case 'closesToday':
      return { label: `오늘 ${badge.time} 마감`, tone: 'error' };
    case 'canceled':
      return { label: '공고 취소', tone: 'error' };
    case 'corrected':
      return { label: '정정', tone: 'error' };
  }
}

const styles = StyleSheet.create({
  container: {
    gap: spacing[8],
    padding: spacing[16],
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius[16],
    backgroundColor: colors.surface,
  },
  pressed: {
    backgroundColor: colors.bgSubtle,
  },
  text: {
    gap: spacing[4],
  },
  title: {
    ...textStyles.body16Bold,
    color: colors.textPrimary,
  },
  meta: {
    ...textStyles.caption12Medium,
    color: colors.textSecondary,
  },
  schedule: {
    ...textStyles.caption12Regular,
    color: colors.textSecondary,
  },
  badges: {
    flexDirection: 'row',
    gap: spacing[4],
    marginTop: spacing[4],
  },
});

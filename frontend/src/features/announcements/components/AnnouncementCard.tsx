import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Badge, type BadgeTone } from '@/components/Badge';
import { colors } from '@/theme/colors';
import { radius, spacing } from '@/theme/spacing';
import { textStyles } from '@/theme/typography';
import type { DateKey } from '@/utils/date';

import { splitByKeyword } from '../keywordHighlight';
import { getNoticeBadges, getReceiptLine, getRegionLine } from '../receipt';
import type { NoticeBadge, NoticeListItem } from '../types';

/** 마감 D-n을 빨간 배지로 바꾸는 기준. Figma 배지 모음(10/28 결정)은 D-2부터 강조한다. */
const CLOSING_SOON_DAYS = 2;

interface AnnouncementCardProps {
  notice: NoticeListItem;
  /** 응답의 기준 날짜(`asOf`). D-day를 이 날짜로 센다 */
  today: DateKey;
  onPress: (noticeId: string) => void;
  /** 제목에서 강조할 검색어(검색 화면) */
  highlightKeyword?: string;
  /** 연회색 바탕 위에 놓는 테두리 없는 카드(검색 화면) */
  isBorderless?: boolean;
}

/**
 * 공고 카드(Figma Notice Card `354:279`). 공급주체·지역·총 호수 줄, 접수일 줄, 배지.
 * 단지 이미지·조회수·스크랩은 데이터가 없거나 보류라 그리지 않는다.
 * 판정 배지는 Figma에서 보류라 아직 그리지 않는다(-327 열린 질문 1).
 */
export function AnnouncementCard({
  notice,
  today,
  onPress,
  highlightKeyword,
  isBorderless = false,
}: AnnouncementCardProps) {
  const badges = getNoticeBadges(notice, today);
  const metaItems = [
    notice.agency,
    getRegionLine(notice),
    notice.totalUnits !== null ? `총 ${notice.totalUnits.toLocaleString()}호` : null,
  ].filter((item): item is string => item !== null);

  return (
    <Pressable
      accessibilityRole="link"
      onPress={() => onPress(notice.noticeId)}
      style={({ pressed }) => [
        styles.container,
        isBorderless && styles.borderless,
        pressed && styles.pressed,
      ]}
    >
      <View style={styles.text}>
        <Text style={styles.title}>
          {splitByKeyword(notice.title, highlightKeyword).map((part, index) =>
            part.isMatch ? (
              <Text key={index} style={styles.highlight}>
                {part.text}
              </Text>
            ) : (
              part.text
            ),
          )}
        </Text>
        <Text style={styles.meta}>{metaItems.join(' · ')}</Text>
      </View>
      <Text style={styles.schedule}>{getReceiptLine(notice.receipt)}</Text>
      {badges.length > 0 && (
        <View style={styles.badges}>
          {badges.map((badge) => (
            <Badge key={badge.kind} {...getBadgeProps(badge)} />
          ))}
        </View>
      )}
    </Pressable>
  );
}

function getBadgeProps(badge: NoticeBadge): { label: string; tone: BadgeTone } {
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
      return { label: badge.time ? `오늘 ${badge.time} 마감` : '오늘 마감', tone: 'error' };
    case 'firstComeFirstServed':
      return { label: '선착순', tone: 'info' };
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
  borderless: {
    borderWidth: 0,
  },
  pressed: {
    backgroundColor: colors.bgSubtle,
  },
  highlight: {
    color: colors.textAccent,
    backgroundColor: colors.bgInfo,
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

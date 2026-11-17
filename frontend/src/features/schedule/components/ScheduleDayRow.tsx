import { router } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Icon } from '@/components/Icon';
import { colors } from '@/theme/colors';
import { fineSpacing, radius, sizes } from '@/theme/spacing';
import { textStyles } from '@/theme/typography';
import type { DateKey } from '@/utils/date';

import { getScheduleDetailText, getScheduleItemRoute, getScheduleKindLabel } from '../scheduleRows';
import type { ScheduleItem, ScheduleKind } from '../types';

/** 일정 색. 내 신청은 핑크, 관심 지역 공고는 하늘(11/11 확정 C5안). */
export function getScheduleDotColor(kind: ScheduleKind): string {
  return kind === 'mine' ? colors.scheduleMineDot : colors.scheduleInterestDot;
}

interface ScheduleDayRowProps {
  item: ScheduleItem;
  /** 고른 날. 아래 줄 문구(첫날·중간 날·마지막 날)가 이 날짜로 정해진다 */
  date: DateKey;
  /** 오늘. 마감·발표가 오늘이면 아래 줄 앞에 「오늘」을 붙인다 */
  today: DateKey;
  /** 공고 id → 진행 중 신청 기록 id. 일정에 신청 기록 id가 없을 때(홈 A21) 찾는다 */
  applicationIdByNoticeId?: ReadonlyMap<string, string>;
  /** 화면을 옮기기 직전. 그날 카드(Modal)는 여기서 닫아야 다음 화면 위에 남지 않는다 */
  onNavigate?: () => void;
  /** 공고 이름 줄 수. 홈은 한 줄, 일정 탭 그날 카드는 긴 이름이 잘리지 않게 두 줄까지(-716) */
  titleLines?: number;
  /** 그날 카드를 끄는 중에는 누름을 막는다 */
  disabled?: boolean;
}

const EMPTY_APPLICATION_IDS: ReadonlyMap<string, string> = new Map();

/**
 * 그날 일정 줄 하나(Figma M6-b). 홈 공고 일정과 일정 탭 그날 카드가 같이 쓴다.
 * 누르면 내 신청은 공고 상세 일정 탭(서류 제출은 할 일 화면 「서류」 탭), 관심 지역 공고는 공고 상세로 간다.
 */
export function ScheduleDayRow({
  item,
  date,
  today,
  applicationIdByNoticeId = EMPTY_APPLICATION_IDS,
  onNavigate,
  titleLines = 1,
  disabled = false,
}: ScheduleDayRowProps) {
  const detail = getScheduleDetailText(item, date, today);

  function handlePress() {
    onNavigate?.();
    router.push(getScheduleItemRoute(item, applicationIdByNoticeId));
  }

  return (
    <Pressable
      accessibilityRole="link"
      disabled={disabled}
      onPress={handlePress}
      style={styles.row}
    >
      <View style={styles.texts}>
        <View style={styles.kindRow}>
          <View style={[styles.dot, { backgroundColor: getScheduleDotColor(item.kind) }]} />
          <Text style={styles.kindLabel}>{getScheduleKindLabel(item)}</Text>
        </View>
        <Text numberOfLines={titleLines} style={styles.noticeTitle}>
          {item.noticeTitle}
        </Text>
        {detail ? <Text style={styles.detail}>{detail}</Text> : null}
      </View>
      <Icon name="chevron-right" size={16} color={colors.iconInactive} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: fineSpacing[10],
    paddingVertical: fineSpacing[9],
  },
  texts: {
    flex: 1,
    gap: fineSpacing[2],
  },
  kindRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: fineSpacing[5],
  },
  dot: {
    width: sizes.scheduleLegendDot,
    height: sizes.scheduleLegendDot,
    borderRadius: radius.full,
  },
  // 종류 글자는 두 일정 모두 같은 회색. 누구 일정인지는 점 색으로만 나눈다.
  kindLabel: {
    ...textStyles.caption11Bold,
    color: colors.textSecondary,
  },
  noticeTitle: {
    ...textStyles.body16Bold,
    color: colors.textPrimary,
  },
  detail: {
    ...textStyles.caption12Regular,
    color: colors.textSecondary,
  },
});

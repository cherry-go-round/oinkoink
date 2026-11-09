import { Pressable, StyleSheet, Text, View } from 'react-native';

import { colors } from '@/theme/colors';
import { fineSpacing, radius, sizes, spacing } from '@/theme/spacing';
import { textStyles } from '@/theme/typography';
import { formatMonthDayWeekday, type DateKey } from '@/utils/date';

import { getScheduleDateText, getScheduleTitle } from '../schedulePeriods';
import type { ScheduleItem } from '../types';

/** 줄 오른쪽 바로가기. */
export interface ScheduleLink {
  label: string;
  onPress: () => void;
}

interface DayScheduleListProps {
  date: DateKey;
  today: DateKey;
  items: ScheduleItem[];
  getLink: (item: ScheduleItem) => ScheduleLink;
}

/**
 * 고른 날짜의 일정 목록(Figma 07 `1699:3128` 날짜 일정·`1699:3308` 일정 없는 날).
 * 줄마다 일정 이름·기간과 바로가기(서류 준비하기·공고 보기)를 둔다.
 */
export function DayScheduleList({ date, today, items, getLink }: DayScheduleListProps) {
  const meta = [date === today ? '오늘' : null, items.length > 0 ? `${items.length}개` : null]
    .filter(Boolean)
    .join(' · ');

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <Text style={styles.date}>{formatMonthDayWeekday(date)}</Text>
        {meta ? <Text style={styles.meta}>{meta}</Text> : null}
      </View>
      {items.length === 0 ? (
        <Text style={styles.empty}>이 날은 일정이 없어요</Text>
      ) : (
        items.map((item) => {
          const isMine = item.kind === 'mine';
          const link = getLink(item);
          return (
            <View key={item.id} style={styles.row}>
              <View style={[styles.mark, isMine ? styles.mineMark : styles.interestMark]} />
              <View style={styles.texts}>
                <Text style={styles.title}>{getScheduleTitle(item)}</Text>
                <Text style={styles.dateText}>{getScheduleDateText(item, today)}</Text>
              </View>
              <Pressable
                accessibilityRole="link"
                hitSlop={spacing[8]}
                onPress={link.onPress}
                style={styles.link}
              >
                <Text style={styles.linkLabel}>{link.label}</Text>
              </Pressable>
            </View>
          );
        })
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: fineSpacing[2],
    paddingVertical: spacing[16],
    paddingHorizontal: spacing[20],
  },
  header: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: fineSpacing[6],
    paddingBottom: fineSpacing[6],
  },
  date: {
    ...textStyles.body16Bold,
    color: colors.textPrimary,
  },
  meta: {
    ...textStyles.label13Medium,
    color: colors.textSecondary,
  },
  empty: {
    ...textStyles.body14Medium,
    paddingVertical: spacing[20],
    color: colors.textSecondary,
    textAlign: 'center',
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[12],
    paddingVertical: fineSpacing[10],
  },
  mark: {
    alignSelf: 'stretch',
    width: sizes.scheduleMark,
    borderRadius: radius[2],
  },
  mineMark: {
    backgroundColor: colors.scheduleMine,
  },
  interestMark: {
    backgroundColor: colors.scheduleInterestMark,
  },
  texts: {
    flex: 1,
    gap: fineSpacing[2],
  },
  // 두 종류 모두 같은 글씨색. 종류는 왼쪽 막대 색으로만 나눈다.
  title: {
    ...textStyles.body15Bold,
    color: colors.textPrimary,
  },
  dateText: {
    ...textStyles.caption12Regular,
    color: colors.textSecondary,
  },
  link: {
    paddingVertical: fineSpacing[3],
    paddingHorizontal: fineSpacing[6],
    borderRadius: radius[6],
  },
  linkLabel: {
    ...textStyles.body13Bold,
    color: colors.textAccent,
  },
});

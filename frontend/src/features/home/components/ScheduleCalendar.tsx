import { Image } from 'expo-image';
import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { colors } from '@/theme/colors';
import { fineSpacing, radius, sizes, spacing } from '@/theme/spacing';
import { textStyles } from '@/theme/typography';
import {
  shiftDate,
  formatMonthDayWeekday,
  formatWeekRange,
  getDayOfMonth,
  getWeekStart,
  listWeekDates,
  WEEKDAY_LABELS,
  type DateKey,
} from '@/utils/date';

import type { ScheduleEvent } from '../types';

interface ScheduleCalendarProps {
  today: DateKey;
  events: ScheduleEvent[];
  /** 다른 주로 넘겼을 때. 받은 기간 밖이면 화면이 그 주 일정을 다시 부른다(A21) */
  onWeekChange?: (weekStart: DateKey) => void;
}

/** 이번 주부터 보이는 주간 달력. 일정 있는 날은 점, 오늘은 남색 원. 날짜를 누르면 그날 일정이 아래에 보인다. */
export function ScheduleCalendar({ today, events, onWeekChange }: ScheduleCalendarProps) {
  const [weekStart, setWeekStart] = useState(() => getWeekStart(today));
  // undefined면 아직 고르지 않아 그 주의 첫 일정 날짜를 보여 준다(일정이 늦게 와도 맞게).
  // null이면 고른 날짜가 없어 아래 일정 칸을 숨긴다.
  const [pickedDate, setPickedDate] = useState<DateKey | null | undefined>(undefined);
  const firstDateFrom = weekStart === getWeekStart(today) ? today : weekStart;
  const selectedDate =
    pickedDate === undefined
      ? (findFirstEventDate(events, weekStart, firstDateFrom) ?? null)
      : pickedDate;

  const weekDates = listWeekDates(weekStart);
  const selectedEvents = events.filter((event) => event.date === selectedDate);

  function handleWeekChange(offsetDays: number) {
    const nextWeekStart = shiftDate(weekStart, offsetDays);
    setWeekStart(nextWeekStart);
    setPickedDate(undefined);
    onWeekChange?.(nextWeekStart);
  }

  return (
    <View style={styles.container}>
      <View style={styles.monthRow}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="이전 주"
          hitSlop={spacing[12]}
          onPress={() => handleWeekChange(-7)}
        >
          <Text style={styles.arrow}>‹</Text>
        </Pressable>
        <Text style={styles.weekRange}>{formatWeekRange(weekStart)}</Text>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="다음 주"
          hitSlop={spacing[12]}
          onPress={() => handleWeekChange(7)}
        >
          <Text style={styles.arrow}>›</Text>
        </Pressable>
      </View>

      <View style={styles.weekdayRow}>
        {WEEKDAY_LABELS.map((weekday) => (
          <Text key={weekday} style={styles.weekday}>
            {weekday}
          </Text>
        ))}
      </View>

      <View style={styles.dayRow}>
        {weekDates.map((date) => {
          const hasEvent = events.some((event) => event.date === date);
          const isToday = date === today;
          return (
            <Pressable
              key={date}
              accessibilityRole="button"
              accessibilityLabel={formatMonthDayWeekday(date)}
              accessibilityState={{ selected: date === selectedDate }}
              onPress={() => setPickedDate(date)}
              style={styles.day}
            >
              {hasEvent ? (
                <Image source={require('@/assets/icons/schedule-dot.svg')} style={styles.dot} />
              ) : (
                <View style={styles.dot} />
              )}
              <View style={[styles.dayCircle, isToday && styles.todayCircle]}>
                <Text style={[styles.dayNumber, isToday && styles.todayNumber]}>
                  {getDayOfMonth(date)}
                </Text>
              </View>
            </Pressable>
          );
        })}
      </View>

      {selectedDate !== null && selectedEvents.length > 0 && (
        <View style={styles.selectedDate}>
          <Text style={styles.selectedDateLabel}>{formatMonthDayWeekday(selectedDate)}</Text>
          {selectedEvents.map((event) => (
            <Pressable
              key={event.id}
              accessibilityRole="link"
              onPress={() =>
                router.push({
                  pathname: '/announcements/[id]',
                  params: { id: event.announcementId },
                })
              }
            >
              <Text
                style={styles.selectedEvent}
              >{`${event.label} · ${event.announcementTitle}  ›`}</Text>
            </Pressable>
          ))}
        </View>
      )}
    </View>
  );
}

/** 주 안에서 `from` 이후 첫 일정 날짜. 없으면 undefined. */
function findFirstEventDate(
  events: ScheduleEvent[],
  weekStart: DateKey,
  from: DateKey,
): DateKey | undefined {
  const weekEnd = shiftDate(weekStart, 6);
  const dates = events
    .map((event) => event.date)
    .filter((date) => date >= from && date <= weekEnd)
    .sort();
  return dates[0];
}

const styles = StyleSheet.create({
  container: {
    gap: fineSpacing[6],
    paddingVertical: spacing[12],
    paddingHorizontal: fineSpacing[14],
    borderRadius: radius[16],
    backgroundColor: colors.bgSubtle,
  },
  monthRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    height: sizes.calendarRowHeight,
  },
  arrow: {
    ...textStyles.title18Bold,
    color: colors.textSecondary,
  },
  weekRange: {
    ...textStyles.body14Bold,
    color: colors.textPrimary,
  },
  weekdayRow: {
    flexDirection: 'row',
    height: sizes.calendarRowHeight,
    alignItems: 'center',
  },
  weekday: {
    ...textStyles.body14Medium,
    flex: 1,
    textAlign: 'center',
    color: colors.textSecondary,
  },
  dayRow: {
    flexDirection: 'row',
    height: sizes.calendarDayHeight,
  },
  day: {
    flex: 1,
    alignItems: 'center',
    gap: fineSpacing[3],
  },
  dot: {
    width: sizes.scheduleDot,
    height: sizes.scheduleDot,
  },
  dayCircle: {
    alignItems: 'center',
    justifyContent: 'center',
    width: sizes.calendarDayCircle,
    height: sizes.calendarDayCircle,
    borderRadius: radius.full,
  },
  todayCircle: {
    backgroundColor: colors.textAccent,
  },
  dayNumber: {
    ...textStyles.body14Medium,
    color: colors.textPrimary,
  },
  todayNumber: {
    color: colors.textInverse,
  },
  selectedDate: {
    gap: fineSpacing[3],
    minHeight: sizes.selectedDateMinHeight,
    paddingVertical: spacing[8],
    paddingHorizontal: fineSpacing[10],
    borderRadius: radius[10],
    backgroundColor: colors.surface,
  },
  selectedDateLabel: {
    ...textStyles.caption11Bold,
    color: colors.textAccent,
  },
  selectedEvent: {
    ...textStyles.caption12Medium,
    color: colors.textPrimary,
  },
});

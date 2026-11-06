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

import {
  createCalendarSelection,
  findFirstEventDate,
  getSelectedSchedule,
  type CalendarSelection,
} from '../calendarSelection';
import type { ScheduleEvent } from '../types';

interface ScheduleCalendarProps {
  today: DateKey;
  events: ScheduleEvent[];
  /** 다른 주로 넘겼을 때. 받은 기간 밖이면 화면이 그 주 일정을 다시 부른다(A21) */
  onWeekChange?: (weekStart: DateKey) => void;
}

/**
 * 이번 주부터 보이는 주간 달력. 일정 있는 날은 점, 오늘은 남색 원, 고른 날짜는 남색 외곽선.
 * 날짜를 누르면 그날 일정이 아래에 보이고, 주를 넘겨도 다른 날짜를 누를 때까지 유지한다(-478).
 */
export function ScheduleCalendar({ today, events, onWeekChange }: ScheduleCalendarProps) {
  const [weekStart, setWeekStart] = useState(() => getWeekStart(today));
  // null이면 아직 고르지 않아 보이는 주의 첫 일정 날짜를 보여 준다(일정이 늦게 와도 맞게).
  const [selection, setSelection] = useState<CalendarSelection | null>(null);
  const firstDateFrom = weekStart === getWeekStart(today) ? today : weekStart;
  const autoDate = findFirstEventDate(events, weekStart, firstDateFrom);
  const selected = getSelectedSchedule(selection, events, autoDate);
  const selectedDate = selected?.date ?? null;

  const weekDates = listWeekDates(weekStart);

  function handleWeekChange(offsetDays: number) {
    const nextWeekStart = shiftDate(weekStart, offsetDays);
    setWeekStart(nextWeekStart);
    // 보이던 날짜가 있으면 그대로 두고, 아무 날짜도 없을 때만 새 주의 첫 일정 날짜를 보여 준다.
    if (selection === null && selected !== null) {
      setSelection(selected);
    }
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
          const isSelected = date === selectedDate;
          return (
            <Pressable
              key={date}
              accessibilityRole="button"
              accessibilityLabel={formatMonthDayWeekday(date)}
              accessibilityState={{ selected: isSelected }}
              onPress={() => setSelection(createCalendarSelection(date, events))}
              style={styles.day}
            >
              {hasEvent ? (
                <Image source={require('@/assets/icons/schedule-dot.svg')} style={styles.dot} />
              ) : (
                <View style={styles.dot} />
              )}
              <View
                style={[
                  styles.dayCircle,
                  isToday && styles.todayCircle,
                  isSelected && !isToday && styles.selectedCircle,
                ]}
              >
                <Text
                  style={[
                    styles.dayNumber,
                    isToday && styles.todayNumber,
                    isSelected && !isToday && styles.selectedNumber,
                  ]}
                >
                  {getDayOfMonth(date)}
                </Text>
              </View>
            </Pressable>
          );
        })}
      </View>

      {selected !== null && selected.events.length > 0 && (
        <View style={styles.selectedDate}>
          <Text style={styles.selectedDateLabel}>{formatMonthDayWeekday(selected.date)}</Text>
          {selected.events.map((event) => (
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
  // 고른 날짜(오늘이 아닐 때). Figma 「홈 · 기본」 선택 칸 `297:26`.
  // 회색 달력 바탕에서 bgInfo는 거의 안 보여 같은 계열의 연파랑(stepNeed)을 쓴다.
  // Android는 radius.full만으로는 채운 원이 네모로 보일 때가 있어 지름의 절반을 쓴다.
  selectedCircle: {
    borderRadius: sizes.calendarDayCircle / 2,
    backgroundColor: colors.stepNeed,
  },
  dayNumber: {
    ...textStyles.body14Medium,
    color: colors.textPrimary,
  },
  todayNumber: {
    color: colors.textInverse,
  },
  selectedNumber: {
    ...textStyles.body14Bold,
    color: colors.textAccent,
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

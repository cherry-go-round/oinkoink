import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Icon } from '@/components/Icon';
import { LinkLabel } from '@/components/LinkLabel';
import { getScheduleDotColor, ScheduleDayRow } from '@/features/schedule/components/ScheduleDayRow';
import { HOME_DAY_ROW_LIMIT, sortDayItems } from '@/features/schedule/scheduleRows';
import type { ScheduleItem } from '@/features/schedule/types';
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
  filterDayItems,
  findFirstScheduleDate,
  getSelectedSchedule,
  type CalendarSelection,
} from '../calendarSelection';
import { ScheduleLegend } from './ScheduleLegend';

interface ScheduleCalendarProps {
  today: DateKey;
  items: ScheduleItem[];
  /**
   * 공고 id → 진행 중 신청 기록 id(B1). A21에는 신청 기록 id가 없어, 내 신청 줄을 신청 상세로 보낼 때 쓴다.
   * 찾지 못하면 공고 상세로 보낸다(-669 계획서 열린 질문 1).
   */
  applicationIdByNoticeId: ReadonlyMap<string, string>;
  /** 다른 주로 넘겼을 때. 받은 기간 밖이면 화면이 그 주 일정을 다시 부른다(A21) */
  onWeekChange?: (weekStart: DateKey) => void;
}

/**
 * 이번 주부터 보이는 주간 달력. 일정이 걸친 날은 숫자 아래 색 점(내 신청 먼저, 최대 3개),
 * 오늘은 남색 원, 고른 날짜는 연파랑 원. 날짜를 누르면 그날 일정이 아래에 보이고,
 * 주를 넘겨도 다른 날짜를 누를 때까지 유지한다(-478). 줄 모양은 Figma M6-b(-669).
 */
export function ScheduleCalendar({
  today,
  items,
  applicationIdByNoticeId,
  onWeekChange,
}: ScheduleCalendarProps) {
  const [weekStart, setWeekStart] = useState(() => getWeekStart(today));
  // null이면 아직 고르지 않아 보이는 주의 첫 일정 날짜를 보여 준다(일정이 늦게 와도 맞게).
  const [selection, setSelection] = useState<CalendarSelection | null>(null);
  const firstDateFrom = weekStart === getWeekStart(today) ? today : weekStart;
  const autoDate = findFirstScheduleDate(items, weekStart, firstDateFrom);
  const selected = getSelectedSchedule(selection, items, autoDate);
  const selectedDate = selected?.date ?? null;
  const selectedItems = selected === null ? [] : sortDayItems(selected.items);
  const shownItems = selectedItems.slice(0, HOME_DAY_ROW_LIMIT);
  const hiddenCount = selectedItems.length - shownItems.length;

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

  function handleMorePress(date: DateKey) {
    // 일정 탭(-670)이 `date`로 그날 카드를 연다. `openedAt`은 같은 날짜를 다시 눌러도 다시 열리게 한다.
    router.push({ pathname: '/schedule', params: { date, openedAt: String(Date.now()) } });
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
          <Icon name="chevron-left" size={20} color={colors.textSecondary} />
        </Pressable>
        <Text style={styles.weekRange}>{formatWeekRange(weekStart)}</Text>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="다음 주"
          hitSlop={spacing[12]}
          onPress={() => handleWeekChange(7)}
        >
          <Icon name="chevron-right" size={20} color={colors.textSecondary} />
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
          const dayItems = sortDayItems(filterDayItems(items, date));
          const isToday = date === today;
          const isSelected = date === selectedDate;
          return (
            <Pressable
              key={date}
              accessibilityRole="button"
              accessibilityLabel={
                dayItems.length > 0
                  ? `${formatMonthDayWeekday(date)} 일정 ${dayItems.length}개`
                  : formatMonthDayWeekday(date)
              }
              accessibilityState={{ selected: isSelected }}
              onPress={() => setSelection(createCalendarSelection(date, items))}
              style={styles.day}
            >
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
              <View style={styles.dots}>
                {dayItems.slice(0, HOME_DAY_ROW_LIMIT).map((item) => (
                  <View
                    key={item.id}
                    style={[styles.dot, { backgroundColor: getScheduleDotColor(item.kind) }]}
                  />
                ))}
              </View>
            </Pressable>
          );
        })}
      </View>

      {/* 범례는 날짜 밑 점 바로 아래 오른쪽, 구분선 위(11/11 확정). 위는 주간 달력·범례, 아래는 고른 날 목록. */}
      <View style={styles.legend}>
        <ScheduleLegend />
      </View>

      {selected !== null && selectedItems.length > 0 && (
        <View style={styles.selectedDate}>
          <View style={styles.selectedHeader}>
            <Text style={styles.selectedDateLabel}>{formatMonthDayWeekday(selected.date)}</Text>
            <Text style={styles.selectedCount}>{`일정 ${selectedItems.length}개`}</Text>
          </View>
          {shownItems.map((item) => (
            <ScheduleDayRow
              key={item.id}
              item={item}
              date={selected.date}
              today={today}
              applicationIdByNoticeId={applicationIdByNoticeId}
            />
          ))}
          {hiddenCount > 0 && (
            <Pressable
              accessibilityRole="link"
              hitSlop={spacing[8]}
              onPress={() => handleMorePress(selected.date)}
              style={styles.more}
            >
              <LinkLabel label={`외 ${hiddenCount}건 일정 탭에서 보기`} style={styles.moreLabel} />
            </Pressable>
          )}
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
  dots: {
    flexDirection: 'row',
    gap: fineSpacing[3],
    height: sizes.scheduleDot,
  },
  dot: {
    width: sizes.scheduleDot,
    height: sizes.scheduleDot,
    borderRadius: radius.full,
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
  // 고른 날 목록(Figma 「최종 후보」 C5안 홈). 구분선 아래 날짜 머리와 줄.
  selectedDate: {
    minHeight: sizes.selectedDateMinHeight,
    marginTop: fineSpacing[6],
    paddingTop: spacing[12],
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.border,
  },
  selectedHeader: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: fineSpacing[6],
    paddingBottom: spacing[4],
  },
  selectedDateLabel: {
    ...textStyles.body14Bold,
    color: colors.textPrimary,
  },
  selectedCount: {
    ...textStyles.caption12Regular,
    color: colors.textSecondary,
  },
  more: {
    alignSelf: 'flex-start',
    paddingVertical: spacing[8],
  },
  moreLabel: {
    ...textStyles.caption12Bold,
    color: colors.textAccent,
  },
  // 날짜 밑 점과 붙여 읽히도록 컨테이너 간격(6)을 줄인다.
  legend: {
    alignSelf: 'flex-end',
    marginTop: -fineSpacing[3],
  },
});

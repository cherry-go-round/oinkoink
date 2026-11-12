import { Pressable, StyleSheet, Text, View } from 'react-native';

import { colors } from '@/theme/colors';
import { fineSpacing, radius, sizes, spacing } from '@/theme/spacing';
import { textStyles } from '@/theme/typography';
import {
  formatMonthDayWeekday,
  getDayOfMonth,
  getMonthEnd,
  listWeekDates,
  WEEKDAY_LABELS,
  type DateKey,
} from '@/utils/date';

import {
  getScheduleTitle,
  layoutWeekSegments,
  listMonthWeekStarts,
  MONTH_LANE_LIMIT,
} from '../schedulePeriods';
import type { WeekSegment, ScheduleItem } from '../types';

const SUNDAY = 0;
const SATURDAY = 6;
// 막대가 칸 가장자리에서 들어가는 정도(Figma: 칸 49 안에 막대 47).
const BAR_INSET = 1;

interface MonthCalendarProps {
  monthStart: DateKey;
  items: ScheduleItem[];
  /** 서버 기준 오늘(asOf). 다른 날짜를 골라도 남색 원으로 남는다 */
  today: DateKey;
  /** 마지막으로 연 그날 카드의 날짜. 고르기 전에는 null이라 하늘색 원이 없다 */
  selectedDate: DateKey | null;
  onDatePress: (date: DateKey) => void;
}

/** 요일 글자 색. 일요일 빨강, 토요일 파랑, 평일 회색(Figma C5안 일정 탭). */
function getWeekdayLabelColor(weekday: number): string {
  if (weekday === SUNDAY) {
    return colors.calendarSunday;
  }
  return weekday === SATURDAY ? colors.scheduleSaturday : colors.scheduleWeekday;
}

/** 날짜 숫자 색. 일요일 빨강, 토요일 파랑, 평일 진한 회색. */
function getDayNumberColor(weekday: number): string {
  if (weekday === SUNDAY) {
    return colors.calendarSunday;
  }
  return weekday === SATURDAY ? colors.scheduleSaturday : colors.textPrimary;
}

/**
 * 일정 탭 월 달력(Figma 「최종 후보」 C5안 일정 탭, 11/11 확정 -670). 일~토 주 줄마다 막대를 그린다.
 * 핑크는 내 신청 일정, 하늘은 관심 지역 공고. 주 줄 높이는 96 고정이고 막대는 3줄까지, 넘치는 날은 「+n」.
 * 앞뒤 달 날짜는 흐리게 두고 일정을 그리지 않는다.
 * 오늘은 남색 원, 고른 날짜는 하늘색 원이다(홈 공고 일정 달력과 같다). 오늘을 고르면 남색이다.
 */
export function MonthCalendar({
  monthStart,
  items,
  today,
  selectedDate,
  onDatePress,
}: MonthCalendarProps) {
  const monthEnd = getMonthEnd(monthStart);

  return (
    <View style={styles.container}>
      <View style={styles.weekdays}>
        {WEEKDAY_LABELS.map((label, weekday) => (
          <Text key={label} style={[styles.weekday, { color: getWeekdayLabelColor(weekday) }]}>
            {label}
          </Text>
        ))}
      </View>
      {listMonthWeekStarts(monthStart).map((weekStart) => {
        const { segments, hiddenCounts } = layoutWeekSegments(items, weekStart);
        return (
          <View key={weekStart} style={styles.week}>
            {listWeekDates(weekStart).map((date, weekday) => {
              const isInMonth = date >= monthStart && date <= monthEnd;
              const isSelected = date === selectedDate;
              const isToday = isInMonth && date === today;
              return (
                <Pressable
                  key={date}
                  accessibilityRole="button"
                  accessibilityLabel={`${formatMonthDayWeekday(date)}${isToday ? ', 오늘' : ''}`}
                  accessibilityState={{ selected: isSelected, disabled: !isInMonth }}
                  disabled={!isInMonth}
                  onPress={() => onDatePress(date)}
                  style={styles.day}
                >
                  {/* Android는 바탕 없는 View를 평탄화해 두었다가 고르면 바탕만 그리고 둥근 모서리를 빼먹는다 */}
                  <View
                    collapsable={false}
                    style={[
                      styles.dayCircle,
                      isSelected && styles.selectedCircle,
                      isToday && styles.todayCircle,
                    ]}
                  >
                    <Text
                      style={[
                        styles.dayNumber,
                        {
                          color: isInMonth
                            ? getDayNumberColor(weekday)
                            : colors.scheduleInterestMark,
                        },
                        isSelected && styles.selectedNumber,
                        isToday && styles.todayNumber,
                      ]}
                    >
                      {getDayOfMonth(date)}
                    </Text>
                  </View>
                </Pressable>
              );
            })}
            <View pointerEvents="none" style={StyleSheet.absoluteFill}>
              {segments.map((segment) => (
                <ScheduleBar key={segment.item.id} segment={segment} />
              ))}
              {/* 일정이 넘치는 날은 3번째 줄 자리에 「+n」. 누르면 날짜 칸과 같이 그날 카드가 열린다. */}
              {[...hiddenCounts].map(([column, count]) => (
                <Text
                  key={`more-${column}`}
                  style={[
                    styles.more,
                    {
                      top:
                        sizes.scheduleLaneTop +
                        (MONTH_LANE_LIMIT - 1) * sizes.scheduleLaneHeight +
                        1,
                      left: `${(column * 100) / 7}%`,
                    },
                  ]}
                >
                  {`+${count}`}
                </Text>
              ))}
            </View>
          </View>
        );
      })}
    </View>
  );
}

/** 한 주 안의 막대 조각 하나. 칸 안으로 1씩 들이고 네 모서리를 둥글게 한다(Figma C5안). */
function ScheduleBar({ segment }: { segment: WeekSegment }) {
  const { item, startColumn, endColumn, lane } = segment;
  const isMine = item.kind === 'mine';

  return (
    <View
      style={[
        styles.barSlot,
        {
          top: sizes.scheduleLaneTop + lane * sizes.scheduleLaneHeight,
          left: `${(startColumn * 100) / 7}%`,
          width: `${((endColumn - startColumn + 1) * 100) / 7}%`,
        },
      ]}
    >
      <View
        style={[
          styles.bar,
          { backgroundColor: isMine ? colors.scheduleMine : colors.scheduleInterest },
        ]}
      >
        <Text
          numberOfLines={1}
          style={[
            styles.barLabel,
            { color: isMine ? colors.scheduleMineText : colors.scheduleInterestText },
          ]}
        >
          {getScheduleTitle(item)}
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    paddingHorizontal: spacing[16],
  },
  weekdays: {
    flexDirection: 'row',
    height: sizes.monthWeekdayHeight,
    alignItems: 'center',
  },
  weekday: {
    ...textStyles.caption12Medium,
    flex: 1,
    textAlign: 'center',
  },
  week: {
    flexDirection: 'row',
    height: sizes.monthWeekHeight,
    borderTopWidth: 1,
    borderColor: colors.border,
  },
  day: {
    flex: 1,
    alignItems: 'center',
    paddingTop: spacing[4] - 1,
  },
  dayCircle: {
    alignItems: 'center',
    justifyContent: 'center',
    width: sizes.monthDayCircle,
    height: sizes.monthDayRowHeight,
    borderRadius: radius.full,
  },
  // 고른 날짜(오늘이 아닐 때). 홈 달력과 같은 하늘색(stepNeed).
  selectedCircle: {
    backgroundColor: colors.stepNeed,
  },
  todayCircle: {
    backgroundColor: colors.textAccent,
  },
  dayNumber: {
    ...textStyles.caption12Medium,
  },
  selectedNumber: {
    fontFamily: textStyles.caption12Bold.fontFamily,
    color: colors.textAccent,
  },
  todayNumber: {
    fontFamily: textStyles.caption12Bold.fontFamily,
    color: colors.textInverse,
  },
  barSlot: {
    position: 'absolute',
    paddingHorizontal: BAR_INSET,
  },
  bar: {
    justifyContent: 'center',
    height: sizes.scheduleBarHeight,
    paddingHorizontal: fineSpacing[3],
    borderRadius: radius[4],
  },
  // 두 막대 글자는 같은 굵기·크기. 색만 막대마다 다르다. 막대가 좁아 Caption/10을 쓴다(-697). 자간 -2%.
  // 작은 굵은 글자에 자간을 줄이면 안드로이드에서 획이 붙어 번져 보여 자간을 두지 않는다(-716).
  barLabel: {
    ...textStyles.caption10Bold,
    letterSpacing: 0,
  },
  more: {
    ...textStyles.caption10Medium,
    position: 'absolute',
    width: `${100 / 7}%`,
    height: sizes.scheduleMoreHeight,
    textAlign: 'center',
    color: colors.iconInactive,
  },
});

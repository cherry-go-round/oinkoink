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

import { getScheduleTitle, listMonthWeekStarts, listWeekSegments } from '../schedulePeriods';
import type { ScheduleItem, WeekSegment } from '../types';

const SUNDAY = 0;
const SATURDAY = 6;
// 막대가 칸 가장자리에서 들어가는 정도. 하루짜리 블록은 칸 안쪽 여백만큼만 들어간다.
const BAR_INSET = fineSpacing[3];
const BLOCK_INSET = fineSpacing[2];

interface MonthCalendarProps {
  monthStart: DateKey;
  items: ScheduleItem[];
  /** 서버 기준 오늘(asOf). 다른 날짜를 골라도 남색 원으로 남는다 */
  today: DateKey;
  selectedDate: DateKey;
  onDatePress: (date: DateKey) => void;
}

function getWeekdayColor(weekday: number): string {
  if (weekday === SUNDAY) {
    return colors.calendarSunday;
  }
  return weekday === SATURDAY ? colors.calendarSaturday : colors.textPrimary;
}

/**
 * 일정 탭 월 달력(Figma 07 `1699:3128`). 일~토 주 줄마다 기간 막대와 하루짜리 블록을 그린다.
 * 파랑은 내 신청 일정, 회색은 관심 지역 공고 접수. 앞뒤 달 날짜는 흐리게 두고 일정을 그리지 않는다.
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
          <Text key={label} style={[styles.weekday, { color: getWeekdayColor(weekday) }]}>
            {label}
          </Text>
        ))}
      </View>
      {listMonthWeekStarts(monthStart).map((weekStart) => {
        const segments = listWeekSegments(items, weekStart);
        const laneCount = segments.reduce((count, segment) => Math.max(count, segment.lane + 1), 0);
        const height = Math.max(
          sizes.monthDayMinHeight,
          sizes.scheduleLaneTop + laneCount * sizes.scheduleLaneHeight + fineSpacing[5],
        );
        return (
          <View key={weekStart} style={[styles.week, { height }]}>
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
                          color: isInMonth ? getWeekdayColor(weekday) : colors.scheduleInterestMark,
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
            </View>
          </View>
        );
      })}
    </View>
  );
}

/** 한 주 안의 막대 조각 하나. 진짜 시작·끝인 쪽만 둥글게 하고 칸 안으로 들인다. */
function ScheduleBar({ segment }: { segment: WeekSegment }) {
  const { item, startColumn, endColumn, lane, isStart, isEnd } = segment;
  const isMine = item.kind === 'mine';
  const leftInset = item.isSingleDay ? BLOCK_INSET : isStart ? BAR_INSET : 0;
  const rightInset = item.isSingleDay ? BLOCK_INSET : isEnd ? BAR_INSET : 0;
  const leftRadius = isStart ? radius[4] : 0;
  const rightRadius = isEnd ? radius[4] : 0;

  return (
    <View
      style={[
        styles.barSlot,
        {
          top: sizes.scheduleLaneTop + lane * sizes.scheduleLaneHeight,
          left: `${(startColumn * 100) / 7}%`,
          width: `${((endColumn - startColumn + 1) * 100) / 7}%`,
          paddingLeft: leftInset,
          paddingRight: rightInset,
        },
      ]}
    >
      <View
        style={[
          styles.bar,
          isMine ? styles.mineBar : styles.interestBar,
          {
            borderTopLeftRadius: leftRadius,
            borderBottomLeftRadius: leftRadius,
            borderTopRightRadius: rightRadius,
            borderBottomRightRadius: rightRadius,
          },
        ]}
      >
        <Text numberOfLines={1} style={isMine ? styles.mineLabel : styles.interestLabel}>
          {item.isSingleDay ? item.eventName : getScheduleTitle(item)}
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    paddingHorizontal: fineSpacing[2],
  },
  weekdays: {
    flexDirection: 'row',
  },
  weekday: {
    ...textStyles.caption12Medium,
    flex: 1,
    paddingBottom: fineSpacing[2],
    textAlign: 'center',
  },
  week: {
    flexDirection: 'row',
    borderTopWidth: 1,
    borderColor: colors.scheduleInterest,
  },
  day: {
    flex: 1,
    alignItems: 'center',
    paddingTop: spacing[4],
  },
  dayCircle: {
    alignItems: 'center',
    justifyContent: 'center',
    width: sizes.monthDayCircle,
    height: sizes.monthDayCircle,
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
  },
  bar: {
    justifyContent: 'center',
    paddingLeft: fineSpacing[6],
    paddingRight: fineSpacing[3],
  },
  mineBar: {
    height: sizes.scheduleBarHeight,
    backgroundColor: colors.scheduleMine,
  },
  interestBar: {
    height: sizes.scheduleInterestBarHeight,
    backgroundColor: colors.scheduleInterest,
  },
  mineLabel: {
    ...textStyles.caption10Bold,
    color: colors.textInverse,
  },
  interestLabel: {
    ...textStyles.caption10Medium,
    color: colors.scheduleInterestText,
  },
});

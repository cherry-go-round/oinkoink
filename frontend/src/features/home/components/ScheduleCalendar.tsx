import { router } from 'expo-router';
import { useState } from 'react';
import {
  Animated,
  Easing,
  LayoutAnimation,
  PanResponder,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import { Icon } from '@/components/Icon';
import { LinkLabel } from '@/components/LinkLabel';
import { getScheduleDotColor, ScheduleDayRow } from '@/features/schedule/components/ScheduleDayRow';
import { HOME_DAY_ROW_LIMIT, sortDayItems } from '@/features/schedule/scheduleRows';
import type { ScheduleItem } from '@/features/schedule/types';
import { useReduceMotion } from '@/hooks/useReduceMotion';
import { cardShadow, colors } from '@/theme/colors';
import { fineSpacing, radius, sizes, spacing } from '@/theme/spacing';
import { textStyles } from '@/theme/typography';
import {
  shiftDate,
  formatMonthDayShortWeekday,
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

// Figma 「메모 · 홈 모션」 ⑥⑦
const WEEK_SLIDE_DISTANCE = 24;
const WEEK_SLIDE_DURATION = 200;
const DAY_SELECT_START_SCALE = 0.8;
const DAY_SELECT_DURATION = 150;
const DAY_LIST_HEIGHT_DURATION = 200;
// 이만큼 가로로 움직이면 밀기로 잡고(누르기와 구분), 이만큼 밀고 놓으면 주를 넘긴다(-686).
const SWIPE_START_DISTANCE = 10;
const SWIPE_DISTANCE = 40;

interface ScheduleCalendarProps {
  today: DateKey;
  items: ScheduleItem[];
  /**
   * 공고 id → 진행 중 신청 기록 id(B1). A21에는 신청 기록 id가 없어, 내 신청 서류 제출 줄을 할 일 화면 「서류」 탭으로 보낼 때 쓴다.
   * 찾지 못하면 공고 상세로 보낸다(-669 계획서 열린 질문 1).
   */
  applicationIdByNoticeId: ReadonlyMap<string, string>;
  /** 다른 주로 넘겼을 때. 받은 기간 밖이면 화면이 그 주 일정을 다시 부른다(A21) */
  onWeekChange?: (weekStart: DateKey) => void;
}

/**
 * 이번 주부터 보이는 주간 달력(Figma 홈 확정 `1987:1879`). 일정이 걸친 날은 숫자 아래 색 점(내 신청 먼저, 최대 3개),
 * 오늘은 연회색 원 + 굵은 남색 숫자, 고른 날짜는 남색 원 + 흰 숫자. 날짜를 누르면 그날 일정이 아래에 보이고,
 * 주를 넘겨도 다른 날짜를 누를 때까지 유지한다(-478). ‹ ›로 제한 없이 넘기고, 기간 제목을 누르면 이번 주로 온다.
 */
export function ScheduleCalendar({
  today,
  items,
  applicationIdByNoticeId,
  onWeekChange,
}: ScheduleCalendarProps) {
  const isReduceMotion = useReduceMotion();
  const [weekStart, setWeekStart] = useState(() => getWeekStart(today));
  // ⑥ 날짜 줄 밀기·페이드, ⑦ 고른 날 원 커지기·목록 페이드
  const [weekOffset] = useState(() => new Animated.Value(0));
  const [weekOpacity] = useState(() => new Animated.Value(1));
  const [selectedScale] = useState(() => new Animated.Value(1));
  const [listOpacity] = useState(() => new Animated.Value(1));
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

  function handleWeekChange(nextWeekStart: DateKey) {
    if (nextWeekStart === weekStart) {
      return;
    }
    // 누른 방향(다음 주면 오른쪽)에서 24px 밀려 들어오며 나타난다. 「동작 줄이기」면 페이드만.
    weekOffset.setValue(
      isReduceMotion ? 0 : (nextWeekStart > weekStart ? 1 : -1) * WEEK_SLIDE_DISTANCE,
    );
    weekOpacity.setValue(0);
    Animated.parallel([
      Animated.timing(weekOffset, {
        toValue: 0,
        duration: WEEK_SLIDE_DURATION,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
      Animated.timing(weekOpacity, {
        toValue: 1,
        duration: WEEK_SLIDE_DURATION,
        useNativeDriver: true,
      }),
    ]).start();
    setWeekStart(nextWeekStart);
    // 보이던 날짜가 있으면 그대로 두고, 아무 날짜도 없을 때만 새 주의 첫 일정 날짜를 보여 준다.
    if (selection === null && selected !== null) {
      setSelection(selected);
    }
    onWeekChange?.(nextWeekStart);
  }

  function handleDayPress(date: DateKey) {
    if (date !== selectedDate) {
      // 남색 원이 0.8배에서 커지고, 아래 목록은 새로 나타나며 높이가 부드럽게 바뀐다.
      if (!isReduceMotion) {
        LayoutAnimation.configureNext({
          duration: DAY_LIST_HEIGHT_DURATION,
          update: { type: LayoutAnimation.Types.easeInEaseOut },
        });
        selectedScale.setValue(DAY_SELECT_START_SCALE);
        Animated.timing(selectedScale, {
          toValue: 1,
          duration: DAY_SELECT_DURATION,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true,
        }).start();
      }
      listOpacity.setValue(0);
      Animated.timing(listOpacity, {
        toValue: 1,
        duration: DAY_SELECT_DURATION,
        useNativeDriver: true,
      }).start();
    }
    setSelection(createCalendarSelection(date, items));
  }

  // 날짜 줄을 좌우로 밀면 화살표처럼 주를 넘긴다. 세로 스크롤과 날짜 누르기는 그대로 두려고
  // 가로로 더 많이 움직였을 때만 잡는다. 근거 시트처럼 제스처 래퍼 없이 RN PanResponder를 쓴다.
  const swipeResponder = PanResponder.create({
    onMoveShouldSetPanResponder: (_event, gesture) =>
      Math.abs(gesture.dx) > SWIPE_START_DISTANCE && Math.abs(gesture.dx) > Math.abs(gesture.dy),
    onPanResponderTerminationRequest: () => false,
    onPanResponderRelease: (_event, gesture) => {
      if (gesture.dx <= -SWIPE_DISTANCE) {
        handleWeekChange(shiftDate(weekStart, 7));
      } else if (gesture.dx >= SWIPE_DISTANCE) {
        handleWeekChange(shiftDate(weekStart, -7));
      }
    },
  });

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
          onPress={() => handleWeekChange(shiftDate(weekStart, -7))}
        >
          <Icon name="chevron-left" size={20} color={colors.textSecondary} />
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`${formatWeekRange(weekStart)}, 이번 주로`}
          hitSlop={spacing[8]}
          onPress={() => handleWeekChange(getWeekStart(today))}
        >
          <Text style={styles.weekRange}>{formatWeekRange(weekStart)}</Text>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="다음 주"
          hitSlop={spacing[12]}
          onPress={() => handleWeekChange(shiftDate(weekStart, 7))}
        >
          <Icon name="chevron-right" size={20} color={colors.textSecondary} />
        </Pressable>
      </View>

      <Animated.View
        style={[styles.dayRow, { opacity: weekOpacity, transform: [{ translateX: weekOffset }] }]}
        {...swipeResponder.panHandlers}
      >
        {weekDates.map((date, index) => {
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
              onPress={() => handleDayPress(date)}
              style={styles.day}
            >
              <Text style={styles.weekday}>{WEEKDAY_LABELS[index]}</Text>
              {/* 고른 날이 오늘이면 고른 날 모양(남색)이 이긴다. */}
              <Animated.View
                style={[
                  styles.dayCircle,
                  isToday && styles.todayCircle,
                  isSelected && styles.selectedCircle,
                  isSelected && { transform: [{ scale: selectedScale }] },
                ]}
              >
                <Text
                  style={[
                    styles.dayNumber,
                    isToday && styles.todayNumber,
                    isSelected && styles.selectedNumber,
                  ]}
                >
                  {getDayOfMonth(date)}
                </Text>
              </Animated.View>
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
      </Animated.View>

      {/* 범례는 날짜 밑 점 바로 아래 오른쪽, 구분선 위(11/11 확정). 위는 주간 달력·범례, 아래는 고른 날 목록. */}
      <View style={styles.legend}>
        <ScheduleLegend />
      </View>

      {selected !== null && selectedItems.length > 0 && (
        <Animated.View style={[styles.selectedDate, { opacity: listOpacity }]}>
          <View style={styles.selectedHeader}>
            <Text style={styles.selectedDateLabel}>
              {formatMonthDayShortWeekday(selected.date)}
            </Text>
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
        </Animated.View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: spacing[12],
    paddingTop: spacing[16],
    paddingBottom: spacing[8],
    paddingHorizontal: spacing[16],
    borderRadius: radius[20],
    backgroundColor: colors.surface,
    boxShadow: cardShadow,
  },
  monthRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  weekRange: {
    ...textStyles.body16Bold,
    color: colors.textPrimary,
  },
  dayRow: {
    flexDirection: 'row',
  },
  day: {
    flex: 1,
    alignItems: 'center',
    gap: fineSpacing[6],
  },
  // 요일은 모두 회색(일·토 색 없음, 홈 확정).
  weekday: {
    ...textStyles.caption12Medium,
    color: colors.iconInactive,
  },
  dots: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: fineSpacing[3],
    width: sizes.calendarDotsWidth,
    height: sizes.scheduleDot,
  },
  dot: {
    width: sizes.scheduleDot,
    height: sizes.scheduleDot,
    borderRadius: radius.full,
  },
  // Android는 radius.full만으로는 채운 원이 네모로 보일 때가 있어 지름의 절반을 쓴다.
  dayCircle: {
    alignItems: 'center',
    justifyContent: 'center',
    width: sizes.calendarDayCircle,
    height: sizes.calendarDayCircle,
    borderRadius: sizes.calendarDayCircle / 2,
  },
  todayCircle: {
    backgroundColor: colors.actionDisabled,
  },
  selectedCircle: {
    backgroundColor: colors.textAccent,
  },
  dayNumber: {
    ...textStyles.body16Regular,
    color: colors.textPrimary,
  },
  todayNumber: {
    ...textStyles.body16Bold,
    color: colors.textAccent,
  },
  selectedNumber: {
    ...textStyles.body16Bold,
    color: colors.textInverse,
  },
  // 고른 날 목록(Figma 「최종 후보」 C5안 홈). 구분선 아래 날짜 머리와 줄.
  selectedDate: {
    paddingTop: spacing[12],
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.border,
  },
  // Figma: 구분선 · 머리 · 목록 사이 모두 12, 머리 두 글자는 가운데 맞춤.
  selectedHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: fineSpacing[6],
    paddingBottom: spacing[12],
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
  legend: {
    alignSelf: 'flex-end',
  },
});

import { useQuery } from '@tanstack/react-query';
import { useLocalSearchParams } from 'expo-router';
import { useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Animated,
  Easing,
  PanResponder,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ApiError } from '@/api/client';
import { isMockApi } from '@/api/config';
import { getRequestState } from '@/api/queryState';
import { ErrorState } from '@/components/ErrorState';
import { Icon } from '@/components/Icon';
import { MOCK_TODAY } from '@/features/home/mocks';
import { useBottomNavigationInset } from '@/hooks/useBottomNavigationInset';
import { useInterestRegions } from '@/hooks/useInterestRegions';
import { useReduceMotion } from '@/hooks/useReduceMotion';
import { useRefetchOnFocus } from '@/hooks/useRefetchOnFocus';
import { colors } from '@/theme/colors';
import { radius, sizes, spacing } from '@/theme/spacing';
import { textStyles } from '@/theme/typography';
import { formatYearMonth, getMonthStart, shiftMonth, type DateKey } from '@/utils/date';
import { toRegionCodes } from '@/utils/region/regionCode';

import { listMonthSchedules } from '../api';
import { getSwipeDirection } from '../daySwipe';
import { DayScheduleCard } from '../components/DayScheduleCard';
import { MonthCalendar } from '../components/MonthCalendar';
import { ScheduleLegend } from '../components/ScheduleLegend';
import { scheduleKeys } from '../queryKeys';

const DATE_KEY_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
// ⑦ 달 이동(Figma 07 일정 「메모 · 일정 모션」, -716): 넘긴 방향에서 24px 밀려 들어오며 나타난다(홈 주 이동과 같음).
const MONTH_SLIDE_DISTANCE = 24;
const MONTH_SLIDE_DURATION = 200;
// 가로로 이만큼 넘게, 세로보다 더 움직이면 달력 넘기기로 본다(날짜 누름·세로 스크롤은 그대로).
const MONTH_SWIPE_START = 10;

/** ⑦ 새 달이 넘긴 방향(다음 달이면 오른쪽)에서 밀려 들어오며 나타난다. 「동작 줄이기」면 페이드만. */
function slideMonthIn(
  offset: Animated.Value,
  opacity: Animated.Value,
  direction: -1 | 1,
  isReduceMotion: boolean,
) {
  offset.setValue(isReduceMotion ? 0 : direction * MONTH_SLIDE_DISTANCE);
  opacity.setValue(0);
  Animated.parallel([
    Animated.timing(offset, {
      toValue: 0,
      duration: MONTH_SLIDE_DURATION,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    }),
    Animated.timing(opacity, { toValue: 1, duration: MONTH_SLIDE_DURATION, useNativeDriver: true }),
  ]).start();
}

/** 기기 날짜. 서버 기준 시각(asOf)이 오기 전 처음 보일 달을 정할 때만 쓴다. */
function getDeviceToday(): DateKey {
  const now = new Date();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${now.getFullYear()}-${month}-${day}`;
}

/**
 * 일정 탭(PRE-04, Figma 07 `1720:2330`). 내 신청 일정과 관심 지역 공고 접수를 한 달력에 보인다.
 * 내 신청 일정은 -254, 관심 지역 공고 접수는 A21을 한 달씩 부르고, 관심 지역은 홈과 같은 기기 저장값을 쓴다.
 */
export function ScheduleScreen() {
  const insets = useSafeAreaInsets();
  const bottomNavigationInset = useBottomNavigationInset();
  const { regions, loadError: regionError } = useInterestRegions();
  const regionCodes = regions === null ? [] : toRegionCodes(regions);
  const baseToday = isMockApi ? MOCK_TODAY : getDeviceToday();
  const [monthStart, setMonthStart] = useState(() => getMonthStart(baseToday));
  // 마지막으로 연 그날 카드의 날짜(달력의 하늘색 원). 고르기 전에는 null(Figma C5안처럼 오늘 원만 보인다).
  const [selectedDate, setSelectedDate] = useState<DateKey | null>(null);
  // 열린 그날 카드의 날짜. null이면 닫혀 있다.
  const [cardDate, setCardDate] = useState<DateKey | null>(null);
  const { date: dateParam, openedAt: openedAtParam } = useLocalSearchParams<{
    date?: string;
    openedAt?: string;
  }>();
  const [handledDateRequest, setHandledDateRequest] = useState<string | null>(null);
  // 개발용: mock 모드에서 불러오기 실패 화면을 본다.
  const [isMockFailure, setIsMockFailure] = useState(false);

  useRefetchOnFocus(scheduleKeys.all);
  const schedulesQuery = useQuery({
    queryKey: [...scheduleKeys.month(monthStart, regionCodes), isMockFailure],
    queryFn: () => {
      if (isMockFailure) {
        throw new ApiError(500, 'INTERNAL_ERROR', '개발용 불러오기 실패');
      }
      return listMonthSchedules(monthStart, regionCodes);
    },
    enabled: regions !== null,
    retry: isMockFailure ? false : undefined,
  });
  const schedules = getRequestState(schedulesQuery);

  const today = schedules.data?.today ?? baseToday;
  const items = schedules.data?.items ?? [];

  const { width } = useWindowDimensions();
  const isReduceMotion = useReduceMotion();
  const [monthOffset] = useState(() => new Animated.Value(0));
  const [monthOpacity] = useState(() => new Animated.Value(1));
  const thisMonthStart = getMonthStart(today);

  // 달 바꾸기(‹ ›·달력 옆으로 넘기기·달 이름 누르기 모두). 새 달이 넘긴 방향에서 밀려 들어온다. 「동작 줄이기」면 페이드만.
  function moveToMonth(nextMonthStart: DateKey) {
    if (nextMonthStart === monthStart) {
      return;
    }
    slideMonthIn(monthOffset, monthOpacity, nextMonthStart > monthStart ? 1 : -1, isReduceMotion);
    setMonthStart(nextMonthStart);
    setSelectedDate(null);
    setCardDate(null);
  }

  function handleMonthChange(months: number) {
    moveToMonth(shiftMonth(monthStart, months));
  }

  // 달력을 옆으로 넘기면 이전·다음 달(-716). 왼쪽으로 넘기면 다음 달.
  const monthSwipe = useMemo(
    () =>
      PanResponder.create({
        onMoveShouldSetPanResponderCapture: (_, gesture) =>
          Math.abs(gesture.dx) > MONTH_SWIPE_START && Math.abs(gesture.dx) > Math.abs(gesture.dy),
        onPanResponderRelease: (_, gesture) => {
          const direction = getSwipeDirection(gesture.dx, gesture.vx, width);
          if (direction === 0) {
            return;
          }
          slideMonthIn(monthOffset, monthOpacity, direction, isReduceMotion);
          setMonthStart(shiftMonth(monthStart, direction));
          setSelectedDate(null);
          setCardDate(null);
        },
      }),
    [
      monthStart,
      width,
      isReduceMotion,
      monthOffset,
      monthOpacity,
      setMonthStart,
      setSelectedDate,
      setCardDate,
    ],
  );

  // 날짜(또는 「+n」)를 누르면 그날 카드를 연다. 카드에서 넘긴 날짜도 달력에 고른 날짜로 보인다.
  function handleDatePress(date: DateKey) {
    setSelectedDate(date);
    setCardDate(date);
  }

  // 카드에서 날짜를 넘겼을 때. 넘기는 움직임이 끝나기 전에 카드를 닫았으면(줄을 눌러 화면을 옮김) 다시 열지 않는다.
  function handleCardDateChange(date: DateKey) {
    setSelectedDate(date);
    setCardDate((current) => (current === null ? null : date));
  }

  // 홈 「외 n건 일정 탭에서 보기」(-669)가 `?date=&openedAt=`로 들어오면 그달로 가서 그날 카드를 연다.
  // 렌더 중에 한 번만 반영한다(React 「props가 바뀔 때 state 조정」). 파라미터는 탭에 남아 있으므로
  // 누를 때마다 바뀌는 `openedAt`까지 묶어 비교해, 같은 날짜를 다시 눌러도 다시 열리고
  // 탭에 그냥 돌아올 때는 다시 열리지 않게 한다.
  const validDateParam =
    typeof dateParam === 'string' && DATE_KEY_PATTERN.test(dateParam) ? dateParam : null;
  const dateRequestKey =
    validDateParam === null ? null : `${validDateParam}|${openedAtParam ?? ''}`;
  if (dateRequestKey !== handledDateRequest) {
    setHandledDateRequest(dateRequestKey);
    if (validDateParam !== null) {
      setMonthStart(getMonthStart(validDateParam));
      setSelectedDate(validDateParam);
      setCardDate(validDateParam);
    }
  }

  let content;
  if (regionError) {
    content = (
      <Text accessibilityRole="alert" style={styles.regionError}>
        {regionError}
      </Text>
    );
  } else if (schedules.error) {
    content = (
      <ErrorState
        error={schedules.error}
        message="일정을 불러오지 못했어요"
        onRetryPress={schedules.reload}
      />
    );
  } else {
    content = (
      <>
        <View style={styles.monthBar}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="이전 달"
            hitSlop={spacing[12]}
            onPress={() => handleMonthChange(-1)}
          >
            <Icon name="chevron-left" size={20} color={colors.textSecondary} />
          </Pressable>
          {/* 달 이름을 누르면 이번 달로 온다(홈 주간 달력의 기간 제목과 같은 동작, -716). */}
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`${formatYearMonth(monthStart)}, 이번 달로`}
            disabled={monthStart === thisMonthStart}
            hitSlop={spacing[8]}
            onPress={() => moveToMonth(thisMonthStart)}
          >
            <Text style={styles.monthTitle}>{formatYearMonth(monthStart)}</Text>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="다음 달"
            hitSlop={spacing[12]}
            onPress={() => handleMonthChange(1)}
          >
            <Icon name="chevron-right" size={20} color={colors.textSecondary} />
          </Pressable>
        </View>
        {/* 범례는 달력 바로 아래(4) 오른쪽(Figma 07 「11/12 일정 다듬기 시안」 L4-1, -716) */}
        <Animated.View
          style={[
            styles.calendarBlock,
            { opacity: monthOpacity, transform: [{ translateX: monthOffset }] },
          ]}
          {...monthSwipe.panHandlers}
        >
          <MonthCalendar
            monthStart={monthStart}
            items={items}
            today={today}
            selectedDate={selectedDate}
            onDatePress={handleDatePress}
          />
          <ScheduleLegend />
        </Animated.View>
        {schedules.data ? null : (
          <ActivityIndicator color={colors.textAccent} style={styles.loading} />
        )}
        <DayScheduleCard
          date={schedules.data ? cardDate : null}
          monthStart={monthStart}
          today={today}
          items={items}
          onDateChange={handleCardDateChange}
          onClose={() => setCardDate(null)}
        />
      </>
    );
  }

  return (
    <View style={[styles.container, { paddingTop: insets.top }]}>
      <View style={styles.appBar}>
        <Text style={styles.appBarTitle} accessibilityRole="header">
          일정
        </Text>
      </View>
      {/* 탭바가 내용 위에 겹쳐 있어 그만큼 아래를 띄운다(-704). */}
      <ScrollView
        contentContainerStyle={[
          styles.scrollContent,
          { paddingBottom: spacing[24] + bottomNavigationInset },
        ]}
      >
        {content}
        {isMockApi && __DEV__ ? (
          <Pressable
            accessibilityRole="button"
            onPress={() => setIsMockFailure((value) => !value)}
            style={styles.mockToggle}
          >
            <Text style={styles.mockToggleLabel}>
              {isMockFailure ? '개발용 · 정상 화면으로' : '개발용 · 불러오기 실패 보기'}
            </Text>
          </Pressable>
        ) : null}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.surface,
  },
  // 상단바는 공고 목록과 같다(높이 56, 왼쪽 20, 제목 18 굵게 남색). 달 이동 줄은 공고 목록 상태 탭과 같은
  // 자리·높이(상단바 바로 아래, 48)에 두고 달력이 바로 이어진다(Figma 07 「일정 탭 · 달력」, 11/12 -716).
  appBar: {
    justifyContent: 'center',
    height: sizes.topAppBarHeight,
    paddingLeft: spacing[20],
  },
  appBarTitle: {
    ...textStyles.title18Bold,
    color: colors.textAccent,
  },
  scrollContent: {
    paddingBottom: spacing[24],
  },
  monthBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    height: sizes.statusTabHeight,
    paddingHorizontal: spacing[16],
  },
  calendarBlock: {
    gap: spacing[4],
  },
  monthTitle: {
    ...textStyles.title18Bold,
    color: colors.textPrimary,
  },
  loading: {
    paddingVertical: spacing[40],
  },
  regionError: {
    ...textStyles.body14Medium,
    padding: spacing[20],
    color: colors.statusError,
  },
  mockToggle: {
    alignSelf: 'center',
    marginTop: spacing[16],
    paddingVertical: spacing[8],
    paddingHorizontal: spacing[12],
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: colors.border,
    borderRadius: radius[12],
  },
  mockToggleLabel: {
    ...textStyles.caption12Medium,
    color: colors.textSecondary,
  },
});

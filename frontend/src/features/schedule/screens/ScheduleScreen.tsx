import { useQuery } from '@tanstack/react-query';
import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ApiError } from '@/api/client';
import { isMockApi } from '@/api/config';
import { getRequestState } from '@/api/queryState';
import { ErrorState } from '@/components/ErrorState';
import { Icon } from '@/components/Icon';
import { MOCK_TODAY } from '@/features/home/mocks';
import { useBottomNavigationInset } from '@/hooks/useBottomNavigationInset';
import { useInterestRegions } from '@/hooks/useInterestRegions';
import { useRefetchOnFocus } from '@/hooks/useRefetchOnFocus';
import { colors } from '@/theme/colors';
import { radius, sizes, spacing } from '@/theme/spacing';
import { textStyles } from '@/theme/typography';
import { formatYearMonth, getMonthStart, shiftMonth, type DateKey } from '@/utils/date';
import { toRegionCodes } from '@/utils/region/regionCode';

import { listMonthSchedules } from '../api';
import { DayScheduleCard } from '../components/DayScheduleCard';
import { MonthCalendar } from '../components/MonthCalendar';
import { ScheduleLegend } from '../components/ScheduleLegend';
import { scheduleKeys } from '../queryKeys';

const DATE_KEY_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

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

  function handleMonthChange(months: number) {
    setMonthStart(shiftMonth(monthStart, months));
    setSelectedDate(null);
    setCardDate(null);
  }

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
          <Text style={styles.monthTitle}>{formatYearMonth(monthStart)}</Text>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="다음 달"
            hitSlop={spacing[12]}
            onPress={() => handleMonthChange(1)}
          >
            <Icon name="chevron-right" size={20} color={colors.textSecondary} />
          </Pressable>
        </View>
        <MonthCalendar
          monthStart={monthStart}
          items={items}
          today={today}
          selectedDate={selectedDate}
          onDatePress={handleDatePress}
        />
        <ScheduleLegend />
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
        <Text style={styles.appBarTitle}>일정</Text>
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
  // Figma 「최종 후보」 C5안 일정 탭: 위 16, 좌우 16, 제목·달 이동·달력·범례 사이 12.
  appBar: {
    paddingTop: spacing[16],
    paddingHorizontal: spacing[16],
  },
  appBarTitle: {
    ...textStyles.title22Bold,
    color: colors.textPrimary,
  },
  scrollContent: {
    gap: spacing[12],
    paddingTop: spacing[12],
    paddingBottom: spacing[24],
  },
  monthBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    height: sizes.monthDayRowHeight,
    paddingHorizontal: spacing[16],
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

import { useQuery } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ApiError } from '@/api/client';
import { isMockApi } from '@/api/config';
import { getRequestState } from '@/api/queryState';
import { ErrorState } from '@/components/ErrorState';
import { getHousingApplicationList } from '@/features/application/api';
import { applicationKeys } from '@/features/application/queryKeys';
import { MOCK_TODAY } from '@/features/home/mocks';
import { useInterestRegions } from '@/hooks/useInterestRegions';
import { useRefetchOnFocus } from '@/hooks/useRefetchOnFocus';
import { colors } from '@/theme/colors';
import { radius, sizes, spacing } from '@/theme/spacing';
import { textStyles } from '@/theme/typography';
import { formatYearMonth, getMonthStart, shiftMonth, type DateKey } from '@/utils/date';
import { toRegionCodes } from '@/utils/region/regionCode';

import { listMonthSchedules } from '../api';
import { DayScheduleList, type ScheduleLink } from '../components/DayScheduleList';
import { MonthCalendar } from '../components/MonthCalendar';
import { ScheduleLegend } from '../components/ScheduleLegend';
import { scheduleKeys } from '../queryKeys';
import { filterDayScheduleItems } from '../schedulePeriods';
import type { ScheduleItem } from '../types';

/** 기기 날짜. 서버 기준 시각(asOf)이 오기 전 처음 보일 달을 정할 때만 쓴다. */
function getDeviceToday(): DateKey {
  const now = new Date();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${now.getFullYear()}-${month}-${day}`;
}

/**
 * 일정 탭(PRE-04, Figma 07 `1720:2330`). 내 신청 일정과 관심 지역 공고 접수를 한 달력에 보인다.
 * 데이터는 홈과 같은 A21을 한 달씩 부르고, 관심 지역도 홈과 같은 기기 저장값을 쓴다.
 */
export function ScheduleScreen() {
  const insets = useSafeAreaInsets();
  const { regions, loadError: regionError } = useInterestRegions();
  const regionCodes = regions === null ? [] : toRegionCodes(regions);
  const baseToday = isMockApi ? MOCK_TODAY : getDeviceToday();
  const [monthStart, setMonthStart] = useState(() => getMonthStart(baseToday));
  // null이면 보고 있는 달에 오늘이 있으면 오늘, 없으면 1일을 보인다.
  const [selectedDate, setSelectedDate] = useState<DateKey | null>(null);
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

  // 「서류 준비하기 ›」가 갈 신청 기록. A21에는 신청 id가 없어 진행 중 목록(B2)에서 공고로 찾는다.
  const activeApplicationsQuery = useQuery({
    queryKey: applicationKeys.list('ACTIVE'),
    queryFn: () => getHousingApplicationList('ACTIVE'),
  });

  const today = schedules.data?.today ?? baseToday;
  const shownDate = selectedDate ?? (getMonthStart(today) === monthStart ? today : monthStart);
  const items = schedules.data?.items ?? [];

  function handleMonthChange(months: number) {
    setMonthStart(shiftMonth(monthStart, months));
    setSelectedDate(null);
  }

  function getScheduleLink(item: ScheduleItem): ScheduleLink {
    const applicationId =
      item.kind === 'mine'
        ? activeApplicationsQuery.data?.items.find(
            (application) => application.noticeId === item.noticeId,
          )?.applicationId
        : undefined;
    if (applicationId) {
      // 서류 제출 일정은 서류 체크(10, -210)로, 그 밖의 내 신청 일정은 신청 상세로 보낸다.
      if (item.event === 'DOC_SUBMIT') {
        return {
          label: '서류 준비하기 ›',
          onPress: () =>
            router.push({
              pathname: '/applications/[applicationId]/documents',
              params: { applicationId },
            }),
        };
      }
      return {
        label: '신청 보기 ›',
        onPress: () =>
          router.push({ pathname: '/applications/[applicationId]', params: { applicationId } }),
      };
    }
    return {
      label: '공고 보기 ›',
      onPress: () =>
        router.push({ pathname: '/announcements/[id]', params: { id: item.noticeId } }),
    };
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
            <Text style={styles.monthArrow}>‹</Text>
          </Pressable>
          <Text style={styles.monthTitle}>{formatYearMonth(monthStart)}</Text>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="다음 달"
            hitSlop={spacing[12]}
            onPress={() => handleMonthChange(1)}
          >
            <Text style={styles.monthArrow}>›</Text>
          </Pressable>
        </View>
        <MonthCalendar
          monthStart={monthStart}
          items={items}
          today={today}
          selectedDate={shownDate}
          onDatePress={setSelectedDate}
        />
        <ScheduleLegend />
        <View style={styles.divider} />
        {schedules.data ? (
          <DayScheduleList
            date={shownDate}
            today={today}
            items={filterDayScheduleItems(items, shownDate)}
            getLink={getScheduleLink}
          />
        ) : (
          <ActivityIndicator color={colors.textAccent} style={styles.loading} />
        )}
      </>
    );
  }

  return (
    <View style={[styles.container, { paddingTop: insets.top }]}>
      <View style={styles.appBar}>
        <Text style={styles.appBarTitle}>일정</Text>
      </View>
      <ScrollView contentContainerStyle={styles.scrollContent}>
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
  appBar: {
    justifyContent: 'center',
    height: sizes.topAppBarHeight,
    paddingHorizontal: spacing[20],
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
    paddingTop: spacing[4],
    paddingBottom: spacing[8],
    paddingHorizontal: spacing[20],
  },
  monthArrow: {
    ...textStyles.symbol20Medium,
    color: colors.textSecondary,
  },
  monthTitle: {
    ...textStyles.title18Bold,
    color: colors.textPrimary,
  },
  divider: {
    height: spacing[8],
    backgroundColor: colors.bgSubtle,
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

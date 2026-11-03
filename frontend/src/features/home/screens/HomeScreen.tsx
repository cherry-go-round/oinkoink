import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ApiError } from '@/api/client';
import { isMockApi } from '@/api/config';
import { EmptyState } from '@/components/EmptyState';
import { ErrorState } from '@/components/ErrorState';
import { useKeyedRequest } from '@/features/announcementDetail/hooks/useKeyedRequest';
import { colors, heroGradient } from '@/theme/colors';
import { radius, sizes, spacing } from '@/theme/spacing';
import { textStyles } from '@/theme/typography';
import { getWeekStart, shiftDate, type DateKey } from '@/utils/date';

import {
  getHomeNoticeCounts,
  listHomeApplications,
  listHomeSchedules,
  toHomeApplications,
} from '../api';
import { AnnouncementSummaryStats } from '../components/AnnouncementSummaryStats';
import {
  EmptyApplicationCard,
  type EmptyApplicationReason,
} from '../components/EmptyApplicationCard';
import { HomeHero } from '../components/HomeHero';
import { HomeTopBar } from '../components/HomeTopBar';
import { InterestRegionButton } from '../components/InterestRegionButton';
import { InterestRegionSheet } from '../components/InterestRegionSheet';
import { MockScenarioSwitcher } from '../components/MockScenarioSwitcher';
import { MyApplicationCard } from '../components/MyApplicationCard';
import { ScheduleCalendar } from '../components/ScheduleCalendar';
import {
  DEFAULT_MOCK_SCENARIO,
  initialInterestRegions,
  MOCK_TODAY,
  mockScenarios,
  regionOptions,
  type MockScenarioKey,
} from '../mocks';
import { toRegionCodes, toRegionNames } from '../regionCode';
import type { HousingApplicationStatus, InterestRegion } from '../types';

/** 한 번에 부르는 달력 기간. 이번 주 일요일부터 4주(명세 A21, 최대 31일). */
const SCHEDULE_WINDOW_DAYS = 28;

/** 기기 날짜. 서버 기준 시각(asOf)이 오기 전 처음 부를 주를 정할 때만 쓴다. */
function getDeviceToday(): DateKey {
  const now = new Date();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${now.getFullYear()}-${month}-${day}`;
}

/** 실 API 모드에서 아직 서버에 없는 API(404)인지. 그 영역은 「준비 중」으로 보인다. */
function isNotReady(error: Error | null): boolean {
  return !isMockApi && error instanceof ApiError && error.status === 404;
}

/**
 * 앱 첫 화면. Figma '06 최종 Wireframes' 홈 섹션(`328:147`).
 * 「내게 맞는 공고」(A20)·「공고 일정」(A21)·「내 공고」(A22)를 따로 부르고, 실패한 영역만 다시 시도를 띄운다.
 */
export function HomeScreen() {
  const insets = useSafeAreaInsets();
  const [scenario, setScenario] = useState<MockScenarioKey>(DEFAULT_MOCK_SCENARIO);
  const [isRegionSheetOpen, setIsRegionSheetOpen] = useState(false);
  // TODO(S15P31A303-354): 관심 지역을 기기에 저장하고 앱을 다시 켜면 불러온다.
  const [interestRegions, setInterestRegions] = useState<InterestRegion[]>(initialInterestRegions);
  const regionCodes = toRegionCodes(interestRegions);
  const regionNames = toRegionNames(interestRegions);

  // 내게 맞는 공고(A20)
  const countsRequest = useKeyedRequest(`counts|${regionCodes.join(',')}`, () =>
    getHomeNoticeCounts(regionCodes),
  );

  // 공고 일정(A21). 받은 기간 밖의 주로 넘기면 그 주부터 4주를 다시 부른다.
  const baseToday = isMockApi ? MOCK_TODAY : getDeviceToday();
  const [scheduleFrom, setScheduleFrom] = useState(() => getWeekStart(baseToday));
  const scheduleTo = shiftDate(scheduleFrom, SCHEDULE_WINDOW_DAYS - 1);
  const schedulesRequest = useKeyedRequest(
    `schedules|${scheduleFrom}|${regionNames.join(',')}`,
    () => listHomeSchedules(scheduleFrom, scheduleTo, regionNames),
  );
  const today = schedulesRequest.data?.today ?? baseToday;

  function handleWeekChange(weekStart: DateKey) {
    if (weekStart < scheduleFrom || shiftDate(weekStart, 6) > scheduleTo) {
      setScheduleFrom(weekStart);
    }
  }

  // 내 공고(A22). 기본 시나리오 밖의 개발용 시나리오는 mock 응답을 바로 쓴다.
  const isLocalScenario = isMockApi && scenario !== DEFAULT_MOCK_SCENARIO;
  const applicationsRequest = useKeyedRequest(
    isLocalScenario ? null : 'applications',
    listHomeApplications,
  );
  const applications = isLocalScenario
    ? toHomeApplications(mockScenarios[scenario].response)
    : applicationsRequest.data;
  // 진행 단계 수정·홈에서 빼기는 화면에서만 반영한다. TODO(S15P31A303-186): 신청 상태 변경 API.
  const [statusOverrides, setStatusOverrides] = useState<Record<string, HousingApplicationStatus>>(
    {},
  );
  const [removedIds, setRemovedIds] = useState<string[]>([]);
  const [emptyReason, setEmptyReason] = useState<EmptyApplicationReason>('archived');
  const myApplications = (applications?.items ?? [])
    .filter((application) => !removedIds.includes(application.id))
    .map((application) => ({
      ...application,
      status: statusOverrides[application.id] ?? application.status,
    }));

  function handleScenarioChange(nextScenario: MockScenarioKey) {
    setScenario(nextScenario);
    setStatusOverrides({});
    setRemovedIds([]);
    setEmptyReason('archived');
  }

  function handleRegionApply(regions: InterestRegion[]) {
    // 관심 지역이 바뀌면 건수·일정 요청 키가 바뀌어 다시 부른다.
    setInterestRegions(regions);
    setIsRegionSheetOpen(false);
  }

  function handleStatusChange(applicationId: string, status: HousingApplicationStatus) {
    setStatusOverrides((previous) => ({ ...previous, [applicationId]: status }));
  }

  // 미선정·취소·포기: 신청 상태가 종료(CLOSED)가 되어 홈에서 빠진다.
  function handleTerminate(applicationId: string) {
    setRemovedIds((previous) => [...previous, applicationId]);
    setEmptyReason('ended');
  }

  // 홈의 내 공고 목록에서만 뺀다. 신청 기록 자체를 지우지는 않는다.
  function handleArchive(applicationId: string) {
    setRemovedIds((previous) => [...previous, applicationId]);
    setEmptyReason('archived');
  }

  let summaryContent;
  if (countsRequest.data) {
    summaryContent = <AnnouncementSummaryStats summary={countsRequest.data} />;
  } else if (countsRequest.error) {
    summaryContent = (
      <ErrorState error={countsRequest.error} onRetryPress={countsRequest.reload} size="inline" />
    );
  } else {
    summaryContent = <ActivityIndicator color={colors.textAccent} style={styles.loading} />;
  }

  let scheduleContent;
  if (isNotReady(schedulesRequest.error)) {
    scheduleContent = (
      <EmptyState
        message="공고 일정은 준비 중이에요."
        description="곧 관심 지역 공고의 접수 일정을 달력으로 보여 드릴게요."
        size="inline"
      />
    );
  } else if (schedulesRequest.error) {
    scheduleContent = (
      <ErrorState
        error={schedulesRequest.error}
        onRetryPress={schedulesRequest.reload}
        size="inline"
      />
    );
  } else {
    scheduleContent = (
      <ScheduleCalendar
        today={today}
        events={schedulesRequest.data?.events ?? []}
        onWeekChange={handleWeekChange}
      />
    );
  }

  let applicationContent;
  if (applications) {
    applicationContent =
      myApplications.length === 0 ? (
        <EmptyApplicationCard reason={emptyReason} />
      ) : (
        myApplications.map((application) => (
          <MyApplicationCard
            key={application.id}
            application={application}
            today={applications.today}
            onStatusChange={handleStatusChange}
            onTerminate={handleTerminate}
            onArchive={handleArchive}
          />
        ))
      );
  } else if (isNotReady(applicationsRequest.error)) {
    applicationContent = (
      <EmptyState
        message="내 공고는 준비 중이에요."
        description="곧 진행 중인 신청과 다음 일정을 여기에서 보여 드릴게요."
        size="inline"
      />
    );
  } else if (applicationsRequest.error) {
    applicationContent = (
      <ErrorState
        error={applicationsRequest.error}
        onRetryPress={applicationsRequest.reload}
        size="inline"
      />
    );
  } else {
    applicationContent = <ActivityIndicator color={colors.textAccent} style={styles.loading} />;
  }

  return (
    <View style={styles.container}>
      <ScrollView style={styles.scroll} contentContainerStyle={styles.scrollContent}>
        <LinearGradient
          colors={heroGradient.colors}
          locations={heroGradient.locations}
          start={heroGradient.start}
          end={heroGradient.end}
          style={[styles.gradient, { height: sizes.heroGradientHeight + insets.top }]}
        />
        <View style={{ paddingTop: insets.top }}>
          <HomeTopBar />
          <HomeHero />
        </View>

        <View style={styles.surface}>
          <View style={styles.sectionHeader}>
            <Text style={styles.sectionTitle}>내게 맞는 공고</Text>
            <InterestRegionButton
              regions={interestRegions}
              onPress={() => setIsRegionSheetOpen(true)}
            />
          </View>
          {summaryContent}

          <View style={styles.sectionHeader}>
            <Text style={styles.sectionTitle}>공고 일정</Text>
          </View>
          {scheduleContent}

          <View style={styles.sectionHeader}>
            <Text style={styles.sectionTitle}>내 공고</Text>
            <Pressable
              accessibilityRole="link"
              onPress={() => router.push('/applications')}
              style={styles.viewAllButton}
            >
              <Text style={styles.viewAllLabel}>전체 보기</Text>
              <Image
                source={require('@/assets/icons/arrow-right.svg')}
                style={styles.viewAllIcon}
              />
            </Pressable>
          </View>
          {applicationContent}

          {/* 개발용 칩은 mock 모드에서만. 실 API 모드에서 목 데이터로 바뀌지 않게 한다. */}
          {isMockApi && (
            <MockScenarioSwitcher
              activeScenario={scenario}
              onScenarioChange={handleScenarioChange}
            />
          )}
          {/* 개발용 임시 진입점(S15P31A303-194). 근거 화면이 목 데이터라 mock 모드에서만 보인다. */}
          {__DEV__ && isMockApi && (
            <Pressable accessibilityRole="link" onPress={() => router.push('/dev/evidence')}>
              <Text style={styles.devLink}>개발용 · 근거 화면 확인 ›</Text>
            </Pressable>
          )}
        </View>
      </ScrollView>

      {isRegionSheetOpen && (
        <InterestRegionSheet
          regionOptions={regionOptions}
          initialRegions={interestRegions}
          onApply={handleRegionApply}
          onClose={() => setIsRegionSheetOpen(false)}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.surface,
  },
  scroll: {
    flex: 1,
  },
  scrollContent: {
    flexGrow: 1,
  },
  gradient: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
  },
  surface: {
    flexGrow: 1,
    gap: spacing[12],
    minHeight: sizes.surfaceMinHeight,
    paddingTop: spacing[20],
    paddingBottom: spacing[24],
    paddingHorizontal: spacing[20],
    borderTopLeftRadius: radius[24],
    borderTopRightRadius: radius[24],
    backgroundColor: colors.surface,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing[8],
  },
  sectionTitle: {
    ...textStyles.title18Bold,
    color: colors.textPrimary,
  },
  viewAllButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[4],
    paddingVertical: spacing[4],
  },
  viewAllLabel: {
    ...textStyles.caption12Bold,
    color: colors.textAccent,
  },
  loading: {
    paddingVertical: spacing[24],
  },
  devLink: {
    ...textStyles.caption12Bold,
    color: colors.textAccent,
  },
  viewAllIcon: {
    width: sizes.iconMedium,
    height: sizes.iconMedium,
  },
});

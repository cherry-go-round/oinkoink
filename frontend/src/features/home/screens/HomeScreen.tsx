import {
  keepPreviousData,
  useQuery,
  useQueryClient,
  type UseQueryResult,
} from '@tanstack/react-query';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import { useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ApiError } from '@/api/client';
import { isMockApi } from '@/api/config';
import { EmptyState } from '@/components/EmptyState';
import { ErrorState } from '@/components/ErrorState';
import { InterestRegionSheet } from '@/components/InterestRegionSheet';
import {
  openApplicationDetail,
  useMultipleApplicationEvidenceSheet,
} from '@/features/multipleApplication/evidence';
import { StatusConfirmationPrompt } from '@/features/statusConfirmation/components/StatusConfirmationPrompt';
import { useInterestRegions } from '@/hooks/useInterestRegions';
import { useRefetchOnFocus } from '@/hooks/useRefetchOnFocus';
import { colors, heroGradient } from '@/theme/colors';
import { radius, sizes, spacing } from '@/theme/spacing';
import { textStyles } from '@/theme/typography';
import { getWeekStart, shiftDate, type DateKey } from '@/utils/date';
import { toRegionCodes } from '@/utils/region/regionCode';
import { regionOptions } from '@/utils/region/regionData';
import type { InterestRegion } from '@/utils/region/types';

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
import { MockScenarioSwitcher } from '../components/MockScenarioSwitcher';
import { MyApplicationCard } from '../components/MyApplicationCard';
import { ScheduleCalendar } from '../components/ScheduleCalendar';
import { DEFAULT_MOCK_SCENARIO, MOCK_TODAY, mockScenarios, type MockScenarioKey } from '../mocks';
import { homeKeys } from '../queryKeys';
import type { HousingApplicationStatus } from '../types';

/** 한 번에 부르는 달력 기간. 이번 주 일요일부터 4주(명세 A21, 최대 31일). */
const SCHEDULE_WINDOW_DAYS = 28;

/** 기기 날짜. 서버 기준 시각(asOf)이 오기 전 처음 부를 주를 정할 때만 쓴다. */
function getDeviceToday(): DateKey {
  const now = new Date();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${now.getFullYear()}-${month}-${day}`;
}

/** 보여 줄 오류. 다시 부르는 중에는 오류 대신 불러오는 중으로 보이게 null. */
function getShownError(query: UseQueryResult<unknown>): Error | null {
  return query.isFetching ? null : query.error;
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
  // 내 공고 카드의 중복신청 안내 「제한 내용 확인 ›」(A8 DUPLICATE_RESTRICTION).
  const noticeEvidence = useMultipleApplicationEvidenceSheet();
  const [scenario, setScenario] = useState<MockScenarioKey>(DEFAULT_MOCK_SCENARIO);
  const [isRegionSheetOpen, setIsRegionSheetOpen] = useState(false);
  const {
    regions: interestRegions,
    loadError: regionError,
    saveError: regionSaveError,
    saveRegions,
    clearSaveError,
  } = useInterestRegions();
  const regionCodes = interestRegions === null ? [] : toRegionCodes(interestRegions);

  // 세 영역 모두 홈 진입·탭 복귀 때 다시 부른다(명세 「홈 호출 구성」). 관심 지역을 읽기 전에는 A20·A21을 부르지 않는다.
  useRefetchOnFocus(homeKeys.all);

  // 위에서 아래로 당기면 새로고침(-669 범위 추가). 탭 복귀와 같이 켜져 있는 홈 요청만 다시 부른다.
  const queryClient = useQueryClient();
  const [isRefreshing, setIsRefreshing] = useState(false);
  async function handleRefresh() {
    setIsRefreshing(true);
    try {
      await queryClient.refetchQueries({ queryKey: homeKeys.all, type: 'active' });
    } finally {
      setIsRefreshing(false);
    }
  }

  // 내게 맞는 공고(A20)
  const countsQuery = useQuery({
    queryKey: homeKeys.noticeCounts(regionCodes),
    queryFn: () => getHomeNoticeCounts(regionCodes),
    enabled: interestRegions !== null,
  });
  const countsError = getShownError(countsQuery);

  // 공고 일정(A21). 받은 기간 밖의 주로 넘기면 그 주부터 4주를 다시 부른다.
  // 다시 부르는 동안에는 이전 일정을 두어 달력이 사라지지 않게 한다(보던 주가 처음으로 돌아가지 않게).
  const baseToday = isMockApi ? MOCK_TODAY : getDeviceToday();
  const [scheduleFrom, setScheduleFrom] = useState(() => getWeekStart(baseToday));
  const scheduleTo = shiftDate(scheduleFrom, SCHEDULE_WINDOW_DAYS - 1);
  const schedulesQuery = useQuery({
    queryKey: homeKeys.schedules(scheduleFrom, scheduleTo, regionCodes),
    queryFn: () => listHomeSchedules(scheduleFrom, scheduleTo, regionCodes),
    enabled: interestRegions !== null,
    placeholderData: keepPreviousData,
  });
  const schedulesError = getShownError(schedulesQuery);
  const today = schedulesQuery.data?.today ?? baseToday;

  function handleWeekChange(weekStart: DateKey) {
    if (weekStart < scheduleFrom || shiftDate(weekStart, 6) > scheduleTo) {
      setScheduleFrom(weekStart);
    }
  }

  // 내 공고(B1). 기본 시나리오 밖의 개발용 시나리오는 mock 응답을 바로 쓴다.
  const isLocalScenario = isMockApi && scenario !== DEFAULT_MOCK_SCENARIO;
  const applicationsQuery = useQuery({
    queryKey: homeKeys.applications(),
    queryFn: listHomeApplications,
    enabled: !isLocalScenario,
  });
  const applicationsError = getShownError(applicationsQuery);
  const applications = isLocalScenario
    ? toHomeApplications(mockScenarios[scenario].response)
    : applicationsQuery.data;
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

  // 공고 일정의 내 신청 줄을 신청 상세로 보낼 때 쓴다(A21에는 신청 기록 id가 없다, -669).
  // 같은 공고에 신청 기록이 둘이면 먼저 온(최근 등록) 기록으로 간다.
  const applicationIdByNoticeId = new Map<string, string>();
  for (const application of applications?.items ?? []) {
    if (application.announcementId && !applicationIdByNoticeId.has(application.announcementId)) {
      applicationIdByNoticeId.set(application.announcementId, application.id);
    }
  }

  function handleScenarioChange(nextScenario: MockScenarioKey) {
    setScenario(nextScenario);
    setStatusOverrides({});
    setRemovedIds([]);
    setEmptyReason('archived');
  }

  // 관심 지역이 바뀌면 건수·일정 요청 키가 바뀌어 다시 부른다.
  async function handleRegionApply(regions: InterestRegion[]) {
    if (await saveRegions(regions)) {
      setIsRegionSheetOpen(false);
    }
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
  if (regionError) {
    summaryContent = (
      <Text accessibilityRole="alert" style={styles.regionError}>
        {regionError}
      </Text>
    );
  } else if (countsQuery.data) {
    summaryContent = <AnnouncementSummaryStats summary={countsQuery.data} />;
  } else if (countsError) {
    summaryContent = (
      <ErrorState error={countsError} onRetryPress={countsQuery.refetch} size="inline" />
    );
  } else {
    summaryContent = <ActivityIndicator color={colors.textAccent} style={styles.loading} />;
  }

  let scheduleContent;
  if (interestRegions === null) {
    scheduleContent = regionError ? null : (
      <ActivityIndicator color={colors.textAccent} style={styles.loading} />
    );
  } else if (isNotReady(schedulesError)) {
    scheduleContent = (
      <EmptyState
        message="공고 일정은 준비 중이에요."
        description="곧 관심 지역 공고의 접수 일정을 달력으로 보여 드릴게요."
        size="inline"
      />
    );
  } else if (schedulesError) {
    scheduleContent = (
      <ErrorState error={schedulesError} onRetryPress={schedulesQuery.refetch} size="inline" />
    );
  } else if (!schedulesQuery.data) {
    // 처음 불러오는 중. 일정 없는 빈 달력과 헷갈리지 않게 달력 대신 불러오는 중을 보인다.
    scheduleContent = <ActivityIndicator color={colors.textAccent} style={styles.loading} />;
  } else {
    scheduleContent = (
      <ScheduleCalendar
        today={today}
        items={schedulesQuery.data.items}
        applicationIdByNoticeId={applicationIdByNoticeId}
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
            onStatusChange={handleStatusChange}
            onTerminate={handleTerminate}
            onArchive={handleArchive}
            onNoticeEvidencePress={noticeEvidence.openEvidence}
            onNoticeActionPress={openApplicationDetail}
          />
        ))
      );
  } else if (isNotReady(applicationsError)) {
    applicationContent = (
      <EmptyState
        message="내 공고는 준비 중이에요."
        description="곧 진행 중인 신청과 다음 일정을 여기에서 보여 드릴게요."
        size="inline"
      />
    );
  } else if (applicationsError) {
    applicationContent = (
      <ErrorState
        error={applicationsError}
        onRetryPress={applicationsQuery.refetch}
        size="inline"
      />
    );
  } else {
    applicationContent = <ActivityIndicator color={colors.textAccent} style={styles.loading} />;
  }

  return (
    <View style={styles.container}>
      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.scrollContent}
        refreshControl={
          <RefreshControl
            refreshing={isRefreshing}
            onRefresh={handleRefresh}
            tintColor={colors.textAccent}
            colors={[colors.textAccent]}
            progressViewOffset={insets.top}
          />
        }
      >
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

        {/* 섹션(제목 + 내용) 사이는 32, 섹션 안 제목과 내용 사이는 12(Foundations 간격 토큰, -689). */}
        <View style={styles.surface}>
          <View style={styles.section}>
            <View style={styles.sectionHeader}>
              <Text style={styles.sectionTitle}>내게 맞는 공고</Text>
              <InterestRegionButton
                regions={interestRegions ?? []}
                onPress={() => {
                  clearSaveError();
                  setIsRegionSheetOpen(true);
                }}
              />
            </View>
            {summaryContent}
          </View>

          <View style={styles.section}>
            <View style={styles.sectionHeader}>
              <Text style={styles.sectionTitle}>공고 일정</Text>
              {/* 일정 탭 전체로(Figma 「최종 후보」 V4). 내 공고의 「전체 보기」와 같은 모양. */}
              <Pressable
                accessibilityRole="link"
                accessibilityLabel="일정 전체 보기"
                onPress={() => router.push('/schedule')}
                style={styles.viewAllButton}
              >
                <Text style={styles.viewAllLabel}>전체 보기</Text>
                <Image
                  source={require('@/assets/icons/arrow-right.svg')}
                  style={styles.viewAllIcon}
                />
              </Pressable>
            </View>
            {scheduleContent}
          </View>

          <View style={styles.section}>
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
          </View>

          {/* 개발용 칩은 mock 모드에서만. 실 API 모드에서 목 데이터로 바뀌지 않게 한다. */}
          {isMockApi && (
            <MockScenarioSwitcher
              activeScenario={scenario}
              onScenarioChange={handleScenarioChange}
            />
          )}
        </View>
      </ScrollView>

      {noticeEvidence.sheet}
      {isRegionSheetOpen && (
        <InterestRegionSheet
          regionOptions={regionOptions}
          initialRegions={interestRegions ?? []}
          onApply={handleRegionApply}
          onClose={() => setIsRegionSheetOpen(false)}
          error={regionSaveError}
        />
      )}
      {/* 07-5 지난 일정 결과 확인. 앱 실행마다 홈에 처음 들어올 때 한 번 묻는다(-589). */}
      <StatusConfirmationPrompt />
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
    gap: spacing[32],
    minHeight: sizes.surfaceMinHeight,
    paddingTop: spacing[20],
    paddingBottom: spacing[24],
    paddingHorizontal: spacing[20],
    borderTopLeftRadius: radius[24],
    borderTopRightRadius: radius[24],
    backgroundColor: colors.surface,
  },
  section: {
    gap: spacing[12],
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
  regionError: {
    ...textStyles.body14Regular,
    color: colors.statusError,
  },
  viewAllIcon: {
    width: sizes.iconMedium,
    height: sizes.iconMedium,
  },
});

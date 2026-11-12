import {
  keepPreviousData,
  useQuery,
  useQueryClient,
  type UseQueryResult,
} from '@tanstack/react-query';
import { LinearGradient } from 'expo-linear-gradient';
import { router, useScrollToTop } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Animated,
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
import { LinkLabel } from '@/components/LinkLabel';
import {
  openApplicationDetail,
  useMultipleApplicationEvidenceSheet,
} from '@/features/multipleApplication/evidence';
import { StatusConfirmationPrompt } from '@/features/statusConfirmation/components/StatusConfirmationPrompt';
import { useBottomNavigationInset } from '@/hooks/useBottomNavigationInset';
import { useInterestRegions } from '@/hooks/useInterestRegions';
import { useRefetchOnFocus } from '@/hooks/useRefetchOnFocus';
import { colors, homeGradient } from '@/theme/colors';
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
import { ContractCompletePopup } from '../components/ContractCompletePopup';
import { HomeHero } from '../components/HomeHero';
import { HomeTopBar } from '../components/HomeTopBar';
import { MockScenarioSwitcher } from '../components/MockScenarioSwitcher';
import { MyApplicationCard } from '../components/MyApplicationCard';
import { ScheduleCalendar } from '../components/ScheduleCalendar';
import { DEFAULT_MOCK_SCENARIO, MOCK_TODAY, mockScenarios, type MockScenarioKey } from '../mocks';
import { homeKeys } from '../queryKeys';
import type { HousingApplicationStatus } from '../types';

/** ① 상단 그라데이션·로고·히어로 페이드인(Figma 「메모 · 홈 모션」). 앱을 처음 열 때만. */
const ENTRY_FADE_DURATION = 200;
let hasPlayedEntry = false;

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
 * 앱 첫 화면. Figma 「NTC-03 홈 · 확정 (11/11 새 버전)」(`1987:1839`).
 * 관심 지역 접수 현황(A20)·「공고 일정」(A21)·「내 공고」(B1)를 따로 부르고, 실패한 영역만 다시 시도를 띄운다.
 */
export function HomeScreen() {
  const insets = useSafeAreaInsets();
  const bottomNavigationInset = useBottomNavigationInset();
  // ⑨ 하단 「홈」을 다시 누르면 맨 위로(탭 레이아웃이 tabPress를 보낸다).
  const scrollRef = useRef<ScrollView>(null);
  useScrollToTop(scrollRef);
  const [isEntering] = useState(() => !hasPlayedEntry);
  const [entryOpacity] = useState(() => new Animated.Value(isEntering ? 0 : 1));
  useEffect(() => {
    hasPlayedEntry = true;
    if (!isEntering) {
      return;
    }
    const animation = Animated.timing(entryOpacity, {
      toValue: 1,
      duration: ENTRY_FADE_DURATION,
      useNativeDriver: true,
    });
    animation.start();
    return () => animation.stop();
  }, [entryOpacity, isEntering]);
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
  // 계약 완료 막대가 다 찬 카드. 목록에서 먼저 온 카드부터 확인 팝업을 하나씩 띄운다.
  const [contractReadyIds, setContractReadyIds] = useState<string[]>([]);
  const myApplications = (applications?.items ?? [])
    .filter((application) => !removedIds.includes(application.id))
    .map((application) => ({
      ...application,
      status: statusOverrides[application.id] ?? application.status,
    }));

  // 공고 일정의 내 신청 줄을 신청 상세로 보낼 때 쓴다(A21에는 신청 기록 id가 없다, -669).
  // 같은 공고에 신청 기록이 둘이면 먼저 온(최근 등록) 기록으로 간다.
  const applicationIdByNoticeId = new Map<string, string>();
  const celebratingApplication = myApplications.find(
    (application) =>
      application.status === 'CONTRACTED' && contractReadyIds.includes(application.id),
  );
  for (const application of applications?.items ?? []) {
    if (application.announcementId && !applicationIdByNoticeId.has(application.announcementId)) {
      applicationIdByNoticeId.set(application.announcementId, application.id);
    }
  }

  function handleScenarioChange(nextScenario: MockScenarioKey) {
    setScenario(nextScenario);
    setStatusOverrides({});
    setRemovedIds([]);
    setContractReadyIds([]);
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
  }

  // 카드가 막대를 다 채운 뒤 부른다. 카드의 대기 시간이 다시 시작되지 않게 같은 함수를 넘긴다.
  const handleContractComplete = useCallback((applicationId: string) => {
    setContractReadyIds((previous) =>
      previous.includes(applicationId) ? previous : [...previous, applicationId],
    );
  }, []);

  // 계약 완료 확인: 홈의 내 공고 목록에서만 뺀다(종료 목록 보관). 신청 기록 자체를 지우지는 않는다.
  // TODO(S15P31A303-186): 신청 상태 변경 API가 생기면 서버에 저장한다.
  function handleContractConfirm(applicationId: string) {
    setRemovedIds((previous) => [...previous, applicationId]);
  }

  function openRegionSheet() {
    clearSaveError();
    setIsRegionSheetOpen(true);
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
        <EmptyState
          message="진행 중인 신청이 없어요."
          description="신청한 공고를 등록하면 다음 할 일을 알려 드려요."
          actions={[{ label: '신청 등록하기', onPress: () => router.push('/applications/new') }]}
          size="card"
        />
      ) : (
        myApplications.map((application) => (
          <MyApplicationCard
            key={application.id}
            application={application}
            onStatusChange={handleStatusChange}
            onTerminate={handleTerminate}
            onContractComplete={handleContractComplete}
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
        ref={scrollRef}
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
        <Animated.View
          style={[
            styles.gradient,
            { height: sizes.heroGradientHeight + insets.top, opacity: entryOpacity },
          ]}
        >
          <LinearGradient
            colors={homeGradient.colors}
            locations={homeGradient.locations}
            start={homeGradient.start}
            end={homeGradient.end}
            style={StyleSheet.absoluteFill}
          />
        </Animated.View>
        <View style={{ paddingTop: insets.top }}>
          <Animated.View style={{ opacity: entryOpacity }}>
            <HomeTopBar />
            <HomeHero
              regions={interestRegions}
              onRegionPress={openRegionSheet}
              isEntering={isEntering}
            />
          </Animated.View>
          {/* 관심 지역 공고 접수 현황(A20). 검색바 아래 12. */}
          <View style={styles.summary}>{summaryContent}</View>
        </View>

        {/* 섹션(제목 + 내용) 사이는 32, 섹션 안 제목과 내용 사이는 12(Foundations 간격 토큰, -689). */}
        {/* 탭바가 흰 판 위에 겹쳐 있어 그만큼 아래를 띄운다(-704). */}
        <View style={[styles.surface, { paddingBottom: spacing[24] + bottomNavigationInset }]}>
          <View style={styles.section}>
            <View style={styles.sectionHeader}>
              <Text style={styles.sectionTitle}>공고 일정</Text>
              {/* 일정 탭 전체로. 내 공고의 「전체 보기」와 같은 모양. */}
              <Pressable
                accessibilityRole="link"
                accessibilityLabel="일정 전체 보기"
                onPress={() => router.push('/schedule')}
                style={styles.viewAllButton}
              >
                <LinkLabel label="전체 보기" style={styles.viewAllLabel} />
              </Pressable>
            </View>
            {scheduleContent}
          </View>

          <View style={styles.section}>
            <View style={styles.sectionHeader}>
              <Text style={styles.sectionTitle}>내 공고</Text>
              <Pressable
                accessibilityRole="link"
                accessibilityLabel="내 공고 전체 보기"
                onPress={() => router.push('/applications')}
                style={styles.viewAllButton}
              >
                <LinkLabel label="전체 보기" style={styles.viewAllLabel} />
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
      {celebratingApplication && (
        <ContractCompletePopup onConfirm={() => handleContractConfirm(celebratingApplication.id)} />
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
  summary: {
    paddingTop: spacing[12],
    paddingBottom: spacing[24],
    paddingHorizontal: spacing[20],
  },
  surface: {
    flexGrow: 1,
    gap: spacing[32],
    minHeight: sizes.surfaceMinHeight,
    paddingTop: sizes.surfaceTopInset,
    paddingBottom: spacing[24],
    paddingHorizontal: spacing[20],
    borderTopLeftRadius: radius[28],
    borderTopRightRadius: radius[28],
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
});

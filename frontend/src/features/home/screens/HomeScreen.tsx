import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { colors, heroGradient } from '@/theme/colors';
import { radius, sizes, spacing } from '@/theme/spacing';
import { textStyles } from '@/theme/typography';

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
import { AnnouncementSummaryStats } from '../components/AnnouncementSummaryStats';
import { ScheduleCalendar } from '../components/ScheduleCalendar';
import { MOCK_TODAY, mockScenarios, regionOptions, type MockScenarioKey } from '../mocks';
import type { HousingApplicationStatus, InterestRegion, MyApplication } from '../types';

/** 앱 첫 화면. Figma '06 최종 Wireframes' 홈 섹션(`328:147`). */
export function HomeScreen() {
  const insets = useSafeAreaInsets();
  const [scenario, setScenario] = useState<MockScenarioKey>('inProgressComplex');
  const [isRegionSheetOpen, setIsRegionSheetOpen] = useState(false);

  // TODO(S15P31A303-332): 홈 API(A20~A22)를 연결하면 목 데이터 대신 응답을 쓴다.
  // 관심 지역·내 공고는 화면에서 바뀌므로 목 데이터를 처음 값으로 state에 둔다.
  const homeData = mockScenarios[scenario].data;
  const [interestRegions, setInterestRegions] = useState(homeData.interestRegions);
  const [myApplications, setMyApplications] = useState(homeData.myApplications);
  const [emptyReason, setEmptyReason] = useState<EmptyApplicationReason>('archived');
  const today = MOCK_TODAY;

  function handleScenarioChange(nextScenario: MockScenarioKey) {
    const nextData = mockScenarios[nextScenario].data;
    setScenario(nextScenario);
    setInterestRegions(nextData.interestRegions);
    setMyApplications(nextData.myApplications);
    setEmptyReason('archived');
  }

  function handleRegionApply(regions: InterestRegion[]) {
    // TODO: 관심 지역 저장 API가 생기면 저장하고, 3칸 요약·일정도 다시 불러온다.
    setInterestRegions(regions);
    setIsRegionSheetOpen(false);
  }

  function handleStatusChange(applicationId: string, status: HousingApplicationStatus) {
    setMyApplications((previous) =>
      previous.map((application): MyApplication =>
        application.id === applicationId ? { ...application, status } : application,
      ),
    );
  }

  // 미선정·취소·포기: 신청 상태가 종료(CLOSED)가 되어 홈에서 빠진다.
  function handleTerminate(applicationId: string) {
    removeApplicationFromHome(applicationId);
    setEmptyReason('ended');
  }

  function handleArchive(applicationId: string) {
    removeApplicationFromHome(applicationId);
    setEmptyReason('archived');
  }

  // 홈의 내 공고 목록에서만 뺀다. 신청 기록 자체를 지우지는 않는다.
  function removeApplicationFromHome(applicationId: string) {
    setMyApplications((previous) =>
      previous.filter((application) => application.id !== applicationId),
    );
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
          <AnnouncementSummaryStats summary={homeData.announcementSummary} />

          <View style={styles.sectionHeader}>
            <Text style={styles.sectionTitle}>공고 일정</Text>
          </View>
          <ScheduleCalendar today={today} events={homeData.scheduleEvents} />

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
          {myApplications.length === 0 ? (
            <EmptyApplicationCard reason={emptyReason} />
          ) : (
            myApplications.map((application) => (
              <MyApplicationCard
                key={application.id}
                application={application}
                today={today}
                onStatusChange={handleStatusChange}
                onTerminate={handleTerminate}
                onArchive={handleArchive}
              />
            ))
          )}

          <MockScenarioSwitcher activeScenario={scenario} onScenarioChange={handleScenarioChange} />
          {/* 개발용 임시 진입점(S15P31A303-194). 공고 상세(S15P31A303-197)가 생기면 지운다. */}
          {__DEV__ && (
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
  devLink: {
    ...textStyles.caption12Bold,
    color: colors.textAccent,
  },
  viewAllIcon: {
    width: sizes.iconMedium,
    height: sizes.iconMedium,
  },
});

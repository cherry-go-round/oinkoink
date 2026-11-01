import { Image } from 'expo-image';
import { router } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button } from '@/components/Button';
import { colors } from '@/theme/colors';
import { fineSpacing, radius, sizes, spacing } from '@/theme/spacing';
import { textStyles } from '@/theme/typography';

import { AnalysisHeroCard } from '../components/AnalysisHeroCard';
import { AnalysisStatePanel } from '../components/AnalysisStatePanel';
import { AnnouncementSummarySection } from '../components/AnnouncementSummarySection';
import { DetailTabs, type DetailTabKey } from '../components/DetailTabs';
import { JourneyAreaPlaceholder } from '../components/JourneyAreaPlaceholder';
import { MockScenarioSwitcher } from '../components/MockScenarioSwitcher';
import { TrackAreaPlaceholder } from '../components/TrackAreaPlaceholder';
import { useAnnouncementDetail } from '../hooks/useAnnouncementDetail';
import { getHeroCopy } from '../labels';
import type { MockAnalysisScenarioKey } from '../mocks';

interface AnnouncementDetailScreenProps {
  noticeId: string;
}

/**
 * 공고 상세(02). Figma '06 최종 Wireframes' 섹션 `721:755`의 확정 화면.
 * 순서: 공고 요약 → 히어로 카드 → 탭 → 「내 분석」(신청 유형 → 선정 과정).
 */
export function AnnouncementDetailScreen({ noticeId }: AnnouncementDetailScreenProps) {
  const insets = useSafeAreaInsets();
  const [activeTab, setActiveTab] = useState<DetailTabKey>('analysis');
  const [scenario, setScenario] = useState<MockAnalysisScenarioKey>('ready');
  const { summary, analysis, isLoading, error, selectedTrack, setSelectedTrackId, reloadAnalysis } =
    useAnnouncementDetail(noticeId, scenario);

  function handleBackPress() {
    // 주소로 바로 들어온 경우(웹 새로고침 등)에는 돌아갈 화면이 없어 공고 목록으로 보낸다.
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace('/announcements');
    }
  }

  function handleNoticeOpenPress() {
    if (summary) {
      router.push({
        pathname: '/documents/[documentId]',
        params: { documentId: summary.noticeDocumentId },
      });
    }
  }

  // 결과 영역. READY에서는 그대로, 정정·실패 중에는 흐린 이전 결과로 쓴다.
  const resultArea =
    analysis && selectedTrack ? (
      <View style={styles.analysisSections}>
        <TrackAreaPlaceholder
          tracks={analysis.tracks}
          selectedTrack={selectedTrack}
          onTrackChange={setSelectedTrackId}
        />
        <JourneyAreaPlaceholder track={selectedTrack} />
      </View>
    ) : null;

  return (
    <View style={[styles.container, { paddingTop: insets.top }]}>
      <View style={styles.topBar}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="뒤로 가기"
          onPress={handleBackPress}
          style={styles.iconButton}
        >
          <Image source={require('@/assets/icons/back.svg')} style={styles.backIcon} />
        </Pressable>
      </View>

      {isLoading && !summary ? (
        <View style={styles.centered}>
          <ActivityIndicator color={colors.textAccent} />
        </View>
      ) : error || !summary || !analysis ? (
        <View style={styles.centered}>
          {/* TODO(S15P31A303-204): 공통 오류 화면이 생기면 바꾼다. */}
          <Text style={styles.message}>공고를 불러오지 못했어요.</Text>
          <Button label="다시 시도" size="small" onPress={reloadAnalysis} />
        </View>
      ) : (
        <ScrollView contentContainerStyle={styles.scrollContent}>
          <AnnouncementSummarySection summary={summary} />
          <AnalysisHeroCard copy={getHeroCopy(analysis)} />
          <View style={styles.switcher}>
            <MockScenarioSwitcher activeScenario={scenario} onScenarioChange={setScenario} />
          </View>
          <View style={styles.tabs}>
            <DetailTabs activeTab={activeTab} onTabChange={setActiveTab} />
          </View>
          <View style={styles.tabBody}>
            {activeTab !== 'analysis' ? (
              <Text style={styles.message}>다음 작업에서 만들어요.</Text>
            ) : analysis.judgmentState === 'READY' ? (
              resultArea
            ) : (
              <AnalysisStatePanel
                analysis={analysis}
                previousResult={resultArea}
                onRetryPress={reloadAnalysis}
                onNoticeOpenPress={handleNoticeOpenPress}
              />
            )}
          </View>
        </ScrollView>
      )}

      {summary ? (
        <View style={[styles.bottomBar, { paddingBottom: insets.bottom + spacing[12] }]}>
          <View style={styles.secondaryAction}>
            <Button label="공고 원문 보기" variant="light" onPress={handleNoticeOpenPress} />
          </View>
          <View style={styles.primaryAction}>
            {/* 신청 바로가기(외부 브라우저로 기관 페이지 열기)는 이번 범위 밖이라 누를 수 없다. */}
            <Button label="신청하러 가기" isDisabled />
          </View>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.surface,
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    height: sizes.topAppBarHeight,
    paddingHorizontal: spacing[12],
  },
  iconButton: {
    alignItems: 'center',
    justifyContent: 'center',
    width: sizes.iconButton,
    height: sizes.iconButton,
    borderRadius: radius.full,
    padding: fineSpacing[6],
  },
  backIcon: {
    width: sizes.iconLarge,
    height: sizes.iconLarge,
  },
  centered: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing[12],
    paddingHorizontal: spacing[40],
  },
  message: {
    ...textStyles.body14Regular,
    color: colors.textSecondary,
    textAlign: 'center',
  },
  scrollContent: {
    paddingBottom: spacing[40],
  },
  switcher: {
    marginTop: spacing[12],
  },
  tabs: {
    marginTop: spacing[16],
  },
  tabBody: {
    paddingHorizontal: spacing[20],
    paddingTop: spacing[24],
  },
  analysisSections: {
    gap: spacing[32],
  },
  bottomBar: {
    flexDirection: 'row',
    gap: spacing[8],
    paddingTop: spacing[12],
    paddingHorizontal: spacing[20],
    borderTopWidth: 1,
    borderColor: colors.divider,
    backgroundColor: colors.surface,
  },
  secondaryAction: {
    flex: 2,
  },
  primaryAction: {
    flex: 3,
  },
});

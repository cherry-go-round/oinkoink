import { Image } from 'expo-image';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState, type ReactNode } from 'react';
import {
  ActivityIndicator,
  Linking,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button } from '@/components/Button';
import { ErrorState } from '@/components/ErrorState';
import { AdditionalQuestionEntryCard } from '@/features/additionalQuestions/components/AdditionalQuestionEntryCard';
import { AdditionalQuestionSheet } from '@/features/additionalQuestions/components/AdditionalQuestionSheet';
import { MockQuestionGroupSwitcher } from '@/features/additionalQuestions/components/MockQuestionGroupSwitcher';
import { filterTrackQuestions } from '@/features/additionalQuestions/flow';
import { useAdditionalQuestions } from '@/features/additionalQuestions/hooks/useAdditionalQuestions';
import { useQuestionSheet } from '@/features/additionalQuestions/hooks/useQuestionSheet';
import { isFileNotFound } from '@/features/evidence/api';
import { EvidenceSheet } from '@/features/evidence/components/EvidenceSheet';
import { getDocumentRouteParams } from '@/features/evidence/routeParams';
import type { EvidenceItem, EvidenceSubject, EvidenceTarget } from '@/features/evidence/types';
import { colors } from '@/theme/colors';
import { fineSpacing, radius, sizes, spacing } from '@/theme/spacing';
import { textStyles } from '@/theme/typography';

import { getFileAccess } from '../api';
import { AnalysisHeroCard } from '../components/AnalysisHeroCard';
import { AnalysisStatePanel } from '../components/AnalysisStatePanel';
import { AnnouncementSummarySection } from '../components/AnnouncementSummarySection';
import { DetailTabs, type DetailTabKey } from '../components/DetailTabs';
import { JourneyArea } from '../components/JourneyArea';
import { MockScenarioSwitcher } from '../components/MockScenarioSwitcher';
import { NoMatchConfirmDialog } from '../components/NoMatchConfirmDialog';
import { HousingTab } from '../components/housing/HousingTab';
import { NoticeInfoTab, type NoticeFileTarget } from '../components/noticeInfo/NoticeInfoTab';
import { ScheduleTab } from '../components/schedule/ScheduleTab';
import { StickyTrackBar } from '../components/StickyTrackBar';
import { Toast } from '../components/Toast';
import { TrackCard } from '../components/TrackCard';
import { TrackIdentificationBlock } from '../components/TrackIdentificationBlock';
import { TrackSelectSheet } from '../components/TrackSelectSheet';
import { type FilterContext, sortUnitsByRegions } from '../filterContext';
import { useAnnouncementDetail } from '../hooks/useAnnouncementDetail';
import { useConditions } from '../hooks/useConditions';
import { useHousingUnits } from '../hooks/useHousingUnits';
import { useNoticeInfo } from '../hooks/useNoticeInfo';
import { useNoticeSchedule } from '../hooks/useNoticeSchedule';
import { useRanking } from '../hooks/useRanking';
import { useSelectionMethods } from '../hooks/useSelectionMethods';
import {
  getApplicantTypeLabel,
  getAutoTransferText,
  getConditionName,
  getHeroCopy,
  getTrackName,
  getTrackSummary,
} from '../labels';
import type { MockAnalysisScenarioKey } from '../mocks';
import type { LinkAction } from '../types';

interface AnnouncementDetailScreenProps {
  noticeId: string;
  /** 공고 목록에서 고른 신청대상·지역. 신청대상은 처음 보는 유형, 지역은 주택 탭 순서에 쓴다 */
  filterContext?: FilterContext;
}

const EMPTY_FILTER_CONTEXT: FilterContext = { applicantTypes: [], regions: [] };

/**
 * 공고 상세(02). Figma '06 최종 Wireframes' 섹션 `721:755`의 확정 화면.
 * 순서: 공고 요약 → 히어로 카드 → 탭 → 「내 분석」(신청 유형 → 선정 과정).
 */
export function AnnouncementDetailScreen({
  noticeId,
  filterContext = EMPTY_FILTER_CONTEXT,
}: AnnouncementDetailScreenProps) {
  const insets = useSafeAreaInsets();
  const [activeTab, setActiveTab] = useState<DetailTabKey>('analysis');
  const [scenario, setScenario] = useState<MockAnalysisScenarioKey>('ready');
  const detail = useAnnouncementDetail(noticeId, scenario, filterContext.applicantTypes);
  const { summary, analysis, selectedTrack } = detail;
  const conditionsRequest = useConditions(selectedTrack?.assessmentId ?? null, scenario);
  const rankingRequest = useRanking(selectedTrack?.assessmentId ?? null, scenario);
  const selectionMethods = useSelectionMethods(noticeId, scenario).data;
  const noticeInfoRequest = useNoticeInfo(noticeId);
  const noticeInfo = noticeInfoRequest.data;
  const noticeScheduleRequest = useNoticeSchedule(noticeId, selectedTrack?.trackId ?? null);
  // 주택 탭은 지금 보는 신청 구분에 배정된 주택만 보여 준다. 판정이 없어 모르면 전체.
  const applicantType = selectedTrack?.applicantType ?? null;
  const housingUnitsRequest = useHousingUnits(noticeId, selectedTrack?.trackId ?? null);
  const [linkErrorMessage, setLinkErrorMessage] = useState<string | null>(null);
  const [questionMessage, setQuestionMessage] = useState<string | null>(null);
  const questionSheet = useQuestionSheet(noticeId, setQuestionMessage);
  // 입구 카드는 보고 있는 신청 구분의 질문만 보여 주고, 버튼은 그 질문을 순서대로 이어 묻는다.
  const remainingQuestions = useAdditionalQuestions(
    noticeId,
    analysis?.assessmentState === 'JUDGED',
    scenario,
  );
  const trackQuestions = selectedTrack
    ? filterTrackQuestions(remainingQuestions, selectedTrack.trackId)
    : [];
  // 근거 시트로 보는 대상. 원문 뷰어로 갔다가 돌아오면 보던 시트를 다시 연다.
  // RN Modal은 다음 화면 위에 남으므로 뷰어로 가기 전에 숨긴다.
  const [evidenceSubject, setEvidenceSubject] = useState<EvidenceSubject | null>(null);
  const [isEvidenceSheetHidden, setIsEvidenceSheetHidden] = useState(false);
  const selectedMethod =
    selectionMethods?.tracks.find((method) => method.trackId === selectedTrack?.trackId) ?? null;
  // 판정이 없을 때 보여 줄 선정 방식: 기본 경로 → 공고의 첫 경로
  const noticeMethod =
    selectionMethods?.tracks.find((method) => method.trackId === analysis?.defaultTrack?.trackId) ??
    selectionMethods?.tracks[0] ??
    null;
  // 고정 바: 「내 분석」 영역의 위치와 그 안 신청 유형 카드 아래 끝을 재서, 카드가 탭 뒤로 지나가면 띄운다.
  const [tabBodyTop, setTabBodyTop] = useState(0);
  const [trackCardBottom, setTrackCardBottom] = useState(0);
  const [isStickyBarVisible, setIsStickyBarVisible] = useState(false);
  const [bottomBarHeight, setBottomBarHeight] = useState(0);

  function handleScroll(event: NativeSyntheticEvent<NativeScrollEvent>) {
    const scrollY = event.nativeEvent.contentOffset.y;
    const isPastCard =
      trackCardBottom > 0 && scrollY + sizes.detailTabHeight > tabBodyTop + trackCardBottom;
    if (isPastCard !== isStickyBarVisible) {
      setIsStickyBarVisible(isPastCard);
    }
  }

  function handleBackPress() {
    // 주소로 바로 들어온 경우(웹 새로고침 등)에는 돌아갈 화면이 없어 공고 목록으로 보낸다.
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace('/announcements');
    }
  }

  // 공고문 파일이 없으면 기관 게시글을 연다(A14 `noticeFileId`).
  function handleNoticeOpenPress() {
    if (summary?.noticeFileId) {
      router.push({
        pathname: '/documents/[documentId]',
        params: { documentId: summary.noticeFileId },
      });
    } else if (summary?.applyUrl) {
      handleLinkOpen(summary.applyUrl);
    }
  }

  useFocusEffect(
    useCallback(() => {
      setIsEvidenceSheetHidden(false);
    }, []),
  );

  // 신청 구분·선정 방식 근거는 공고 근거(A8, noticeId), 그 밖에는 보는 신청 구분의 판정 근거(A7, assessmentId).
  function handleEvidencePress(target: EvidenceTarget) {
    const isNoticeEvidence =
      target.subjectType === 'TRACK' || target.subjectType === 'SELECTION_METHOD';
    setEvidenceSubject({
      ...target,
      assessmentId: isNoticeEvidence ? null : (selectedTrack?.assessmentId ?? null),
      noticeId: isNoticeEvidence ? noticeId : null,
    });
  }

  function handleEvidenceDocumentOpen(subject: EvidenceSubject, item: EvidenceItem) {
    setIsEvidenceSheetHidden(true);
    router.push({
      pathname: '/documents/[documentId]',
      params: { ...getDocumentRouteParams(subject, item) },
    });
  }

  function handleEvidenceNoticeOpen() {
    setEvidenceSubject(null);
    handleNoticeOpenPress();
  }

  // 줄의 [입력하기]는 그 줄의 질문만 연다.
  function handleInputPress(linkAction: LinkAction | null) {
    if (linkAction?.type === 'INPUT') {
      questionSheet.openQuestionIds(linkAction.questionIds);
    }
  }

  function handleHousingUnitPress(unitId: string) {
    const trackParams = selectedTrack
      ? { trackId: selectedTrack.trackId, applicantType: selectedTrack.applicantType }
      : {};
    router.push({
      pathname: '/announcements/[id]/houses/[unitId]',
      params: { id: noticeId, unitId, ...trackParams },
    });
  }

  function handleDocumentOpen(documentId: string) {
    router.push({ pathname: '/documents/[documentId]', params: { documentId } });
  }

  /**
   * 첨부를 연다(A10 `openAction`). PDF는 원문 뷰어, 내려받기는 열 때마다 A9로 새 서명 주소를 받아 연다.
   * 서명 주소로 열 수 없거나 서버가 파일을 받지 못했으면 기관 원문을 연다.
   */
  async function handleNoticeFileOpen(file: NoticeFileTarget) {
    if (file.openAction === 'PDF_VIEWER') {
      handleDocumentOpen(file.fileId);
      return;
    }
    if (file.openAction === 'EXTERNAL_LINK') {
      handleLinkOpen(file.sourceUrl);
      return;
    }
    try {
      const access = await getFileAccess(file.fileId);
      if (access.available && access.url) {
        handleLinkOpen(access.url);
        return;
      }
      setLinkErrorMessage('앱에서 열 수 없는 파일이에요. 기관 원문으로 열게요');
      handleLinkOpen(access.sourceUrl);
    } catch (error) {
      setLinkErrorMessage(
        isFileNotFound(error)
          ? '파일을 찾을 수 없어요'
          : '파일을 열지 못했어요. 다시 시도해 주세요',
      );
    }
  }

  // 기관 페이지·내려받기는 외부 브라우저로 연다(웹에서는 새 탭).
  function handleLinkOpen(url: string) {
    Linking.openURL(url).catch(() => setLinkErrorMessage('페이지를 열지 못했어요'));
  }

  function handleApplyPress() {
    if (summary?.applyUrl) {
      handleLinkOpen(summary.applyUrl);
    }
  }

  // 결과 영역. JUDGED에서는 그대로, 정정·실패 중에는 흐린 이전 결과로 쓴다.
  const resultArea =
    analysis && selectedTrack ? (
      <View style={styles.analysisSections}>
        <View onLayout={(event) => setTrackCardBottom(event.nativeEvent.layout.height)}>
          <TrackCard
            trackName={getTrackName(selectedTrack)}
            summary={getTrackSummary(selectedTrack)}
            autoTransferText={getAutoTransferText(selectedTrack, analysis.tracks)}
            onChangePress={detail.openChangeSheet}
          />
        </View>
        {analysis.assessmentState === 'JUDGED' ? (
          <AdditionalQuestionEntryCard
            questions={trackQuestions}
            onStartPress={() => questionSheet.openQuestions(trackQuestions)}
          />
        ) : null}
        <JourneyArea
          track={selectedTrack}
          conditions={conditionsRequest.data}
          isConditionsFailed={conditionsRequest.error !== null}
          onConditionsRetryPress={conditionsRequest.reload}
          ranking={rankingRequest.data}
          isRankingFailed={rankingRequest.error !== null}
          onRankingRetryPress={rankingRequest.reload}
          method={selectedMethod}
          onConditionInputPress={(condition) => handleInputPress(condition.linkAction)}
          onPointsInputPress={(item) => handleInputPress(item.linkAction)}
          onEvidencePress={handleEvidencePress}
          identificationContent={
            selectedTrack.idStatus === 'MATCH' ? undefined : (
              <TrackIdentificationBlock
                track={selectedTrack}
                onInputPress={() => handleInputPress(selectedTrack.trackResult.linkAction)}
                onEvidencePress={handleEvidencePress}
              />
            )
          }
        />
      </View>
    ) : null;

  const shortResult =
    selectedTrack?.rank.state === 'RANKED' && selectedTrack.rank.value !== null
      ? `예상 ${selectedTrack.rank.value}순위`
      : selectedTrack
        ? getTrackSummary(selectedTrack)
        : null;
  const isAnalysisReady = analysis?.assessmentState === 'JUDGED';

  function handleSummaryRetryPress() {
    detail.reloadSummary();
    detail.reloadAnalysis();
  }

  // 「내 분석」 탭 내용. 판정 요청이 실패하면 공고 요약은 두고 이 자리만 다시 시도로 바꾼다(COM-04).
  let analysisTabContent: ReactNode;
  if (!analysis) {
    analysisTabContent = detail.analysisError ? (
      <View style={styles.analysisRetry}>
        {/* TODO(S15P31A303-342): 판정 영역 실패 처리를 정하면 공통 오류 컴포넌트로 바꾼다. */}
        <Text style={styles.message}>판정 결과를 불러오지 못했어요.</Text>
        <Button label="다시 시도" size="small" onPress={detail.reloadAnalysis} />
      </View>
    ) : (
      <ActivityIndicator color={colors.textAccent} />
    );
  } else if (analysis.assessmentState === 'JUDGED') {
    analysisTabContent = resultArea;
  } else {
    analysisTabContent = (
      <AnalysisStatePanel
        analysis={analysis}
        selectionMethod={noticeMethod}
        previousResult={resultArea}
        onRetryPress={detail.reloadAnalysis}
        onNoticeOpenPress={handleNoticeOpenPress}
      />
    );
  }

  // 공고 정보 탭. 판정과 무관해 판정 상태와 상관없이 그대로 보인다.
  const noticeTabContent = noticeInfo ? (
    <NoticeInfoTab
      info={noticeInfo}
      onFileOpen={handleNoticeFileOpen}
      onLinkOpen={handleLinkOpen}
    />
  ) : noticeInfoRequest.error ? (
    <ErrorState
      error={noticeInfoRequest.error}
      onRetryPress={noticeInfoRequest.reload}
      size="inline"
    />
  ) : (
    <ActivityIndicator color={colors.textAccent} />
  );
  // 일정·서류 탭. 공고 정보 탭처럼 판정 상태와 상관없이 보인다.
  const scheduleTabContent = noticeScheduleRequest.data ? (
    <ScheduleTab schedule={noticeScheduleRequest.data} />
  ) : noticeScheduleRequest.error ? (
    <ErrorState
      error={noticeScheduleRequest.error}
      onRetryPress={noticeScheduleRequest.reload}
      size="inline"
    />
  ) : (
    <ActivityIndicator color={colors.textAccent} />
  );
  // 주택 탭. 신청 유형을 바꾸면 그 신청 구분 기준으로 다시 불러온다.
  const housingTabContent = housingUnitsRequest.data ? (
    <HousingTab
      list={{
        ...housingUnitsRequest.data,
        // 목록에서 고른 지역의 단지·주택을 맨 위로 올린다(-327).
        units: sortUnitsByRegions(housingUnitsRequest.data.units, filterContext.regions),
      }}
      applicantTypeLabel={applicantType ? getApplicantTypeLabel(applicantType) : null}
      onUnitPress={handleHousingUnitPress}
    />
  ) : housingUnitsRequest.error ? (
    <ErrorState
      error={housingUnitsRequest.error}
      onRetryPress={housingUnitsRequest.reload}
      size="inline"
    />
  ) : (
    <ActivityIndicator color={colors.textAccent} />
  );
  const toastMessage = detail.toastMessage ?? linkErrorMessage ?? questionMessage;
  const { hideToast: hideDetailToast } = detail;
  // 토스트는 onHide가 바뀌면 타이머를 다시 거므로 같은 함수를 유지한다.
  const hideToast = useCallback(() => {
    hideDetailToast();
    setLinkErrorMessage(null);
    setQuestionMessage(null);
  }, [hideDetailToast]);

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

      {!summary && detail.isSummaryLoading ? (
        <View style={styles.centered}>
          <ActivityIndicator color={colors.textAccent} />
        </View>
      ) : !summary ? (
        <ErrorState
          error={detail.summaryError ?? new Error('공고를 불러오지 못했어요.')}
          onRetryPress={handleSummaryRetryPress}
        />
      ) : (
        <ScrollView
          contentContainerStyle={styles.scrollContent}
          stickyHeaderIndices={[3]}
          onScroll={handleScroll}
          scrollEventThrottle={16}
        >
          <AnnouncementSummarySection summary={summary} />
          {/* 판정이 없어도 자리를 둬서 고정 탭(stickyHeaderIndices 3)의 순서를 지킨다. */}
          <View>{analysis ? <AnalysisHeroCard copy={getHeroCopy(analysis)} /> : null}</View>
          <View style={styles.switcher}>
            <MockScenarioSwitcher activeScenario={scenario} onScenarioChange={setScenario} />
            {scenario === 'allQuestions' ? (
              <MockQuestionGroupSwitcher onGroupPress={questionSheet.openQuestions} />
            ) : null}
          </View>
          <View style={styles.tabs}>
            <DetailTabs activeTab={activeTab} onTabChange={setActiveTab} />
            {activeTab === 'analysis' && isAnalysisReady && isStickyBarVisible && selectedTrack ? (
              <StickyTrackBar
                trackName={getTrackName(selectedTrack)}
                shortResult={shortResult}
                onChangePress={detail.openChangeSheet}
              />
            ) : null}
          </View>
          <View
            style={styles.tabBody}
            onLayout={(event) => setTabBodyTop(event.nativeEvent.layout.y)}
          >
            {activeTab === 'analysis'
              ? analysisTabContent
              : activeTab === 'notice'
                ? noticeTabContent
                : activeTab === 'schedule'
                  ? scheduleTabContent
                  : housingTabContent}
          </View>
        </ScrollView>
      )}

      {summary ? (
        <View
          style={[styles.bottomBar, { paddingBottom: insets.bottom + spacing[12] }]}
          onLayout={(event) => setBottomBarHeight(event.nativeEvent.layout.height)}
        >
          <View style={styles.secondaryAction}>
            <Button
              label="공고 원문 보기"
              variant="light"
              isDisabled={!summary.noticeFileId && !summary.applyUrl}
              onPress={handleNoticeOpenPress}
            />
          </View>
          <View style={styles.primaryAction}>
            {/* 기관의 공식 신청 페이지를 외부 브라우저로 연다. 주소가 없으면 누를 수 없다. */}
            <Button
              label="신청하러 가기"
              isDisabled={!summary.applyUrl}
              onPress={handleApplyPress}
            />
          </View>
        </View>
      ) : null}

      {toastMessage ? (
        <Toast
          message={toastMessage}
          bottomOffset={bottomBarHeight + spacing[12]}
          onHide={hideToast}
        />
      ) : null}

      <AdditionalQuestionSheet sheet={questionSheet} />
      {analysis && detail.sheetMode ? (
        <TrackSelectSheet
          // 모드가 바뀌면 고르던 값을 버리고 새로 시작한다.
          key={detail.sheetMode}
          mode={detail.sheetMode}
          tracks={analysis.tracks}
          initialTrackId={
            detail.sheetMode === 'repick'
              ? null
              : detail.sheetMode === 'change'
                ? (selectedTrack?.trackId ?? null)
                : (analysis.defaultTrack?.trackId ?? null)
          }
          recommendedTrackId={
            analysis.defaultTrack?.source === 'FIRST_MATCH' ? analysis.defaultTrack.trackId : null
          }
          removedTrackName={detail.removedTrackName}
          onConfirm={detail.selectTrack}
          onClose={detail.closeSheet}
        />
      ) : null}

      {evidenceSubject && !isEvidenceSheetHidden ? (
        <EvidenceSheet
          // 대상이 바뀌면 고른 근거를 버리고 새로 시작한다.
          key={[
            evidenceSubject.subjectType,
            evidenceSubject.subjectId,
            evidenceSubject.assessmentId,
          ].join('|')}
          subject={evidenceSubject}
          onOpenDocument={(item) => handleEvidenceDocumentOpen(evidenceSubject, item)}
          onNoticeOpen={summary ? handleEvidenceNoticeOpen : undefined}
          onClose={() => setEvidenceSubject(null)}
        />
      ) : null}

      {detail.pendingNoMatchTrack ? (
        <NoMatchConfirmDialog
          trackName={getTrackName(detail.pendingNoMatchTrack)}
          conditionName={
            detail.pendingNoMatchTrack.trackResult.blockingConditions[0]
              ? getConditionName(detail.pendingNoMatchTrack.trackResult.blockingConditions[0])
              : null
          }
          onConfirm={detail.confirmNoMatchTrack}
          onCancel={detail.cancelNoMatchTrack}
        />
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
  // 탭 위 간격은 여기 둔다. 고정되는 탭에 여백을 주면 위로 붙었을 때 그 틈으로 뒤 내용이 비친다.
  switcher: {
    marginTop: spacing[12],
    marginBottom: spacing[16],
    gap: spacing[8],
  },
  tabs: {
    backgroundColor: colors.surface,
  },
  tabBody: {
    paddingHorizontal: spacing[20],
    paddingTop: spacing[24],
  },
  analysisSections: {
    gap: spacing[32],
  },
  analysisRetry: {
    alignItems: 'center',
    gap: spacing[12],
    paddingVertical: spacing[24],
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

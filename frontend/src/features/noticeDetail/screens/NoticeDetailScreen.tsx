import { router } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Linking, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ErrorState } from '@/components/ErrorState';
import { MockScenarioSwitcher } from '@/components/MockScenarioSwitcher';
import { Toast } from '@/components/Toast';
import { isFileNotFound } from '@/features/evidence/api';
import { useNoticeBookmark } from '@/features/notice/hooks/useNoticeBookmark';
import { colors } from '@/theme/colors';
import { spacing } from '@/theme/spacing';

import { getFileAccess } from '../api';
import { AssessmentHeroCard } from '../components/AssessmentHeroCard';
import { ApplicationRecordChip } from '../components/ApplicationRecordChip';
import { NoticeSummarySection } from '../components/NoticeSummarySection';
import { DetailBottomBar } from '../components/DetailBottomBar';
import { DetailTabs, type DetailTabKey } from '../components/DetailTabs';
import { DetailTopBar } from '../components/DetailTopBar';
import { MyAssessmentSection } from '../components/MyAssessmentSection';
import { NoMatchConfirmDialog } from '../components/NoMatchConfirmDialog';
import { HousingTab } from '../components/housing/HousingTab';
import { NoticeInfoTab } from '../components/noticeInfo/NoticeInfoTab';
import { ScheduleTab } from '../components/schedule/ScheduleTab';
import { StickyTrackBar } from '../components/StickyTrackBar';
import { TrackSelectSheet } from '../components/TrackSelectSheet';
import { type FilterContext, sortUnitsByRegions } from '../filterContext';
import { useNoticeDetail } from '../hooks/useNoticeDetail';
import { useConditions } from '../hooks/useConditions';
import { useDetailToast } from '../hooks/useDetailToast';
import { useDirectChecks } from '../hooks/useDirectChecks';
import { useRecruitUnits } from '../hooks/useRecruitUnits';
import { useNoticeComplexes } from '../hooks/useNoticeComplexes';
import { useNoticeEvidenceSheet } from '../hooks/useNoticeEvidenceSheet';
import { useNoticeInfo } from '../hooks/useNoticeInfo';
import { useNoticeMultipleApplication } from '../hooks/useNoticeMultipleApplication';
import { useNoticeQuestions } from '../hooks/useNoticeQuestions';
import { useNoticeSchedule } from '../hooks/useNoticeSchedule';
import { useRanking } from '../hooks/useRanking';
import {
  SECTION_DIVIDER_HEIGHT,
  SECTION_DIVIDER_MARGIN,
  TAB_BODY_PADDING_TOP,
  useSectionScroll,
} from '../hooks/useSectionScroll';
import { useSelectionMethods } from '../hooks/useSelectionMethods';
import { shareNoticeToKakaoTalk } from '../kakaoShare';
import {
  getApplicantTypeLabel,
  getConditionName,
  getHeroCopy,
  getNoticeApplyButtonLabel,
  getTrackName,
  getTrackSummary,
  type NoticeFileTarget,
} from '../labels';
import { mockAssessmentScenarios, type MockAssessmentScenarioKey } from '../mocks';
import type { RecruitUnitsResponse } from '../types';

interface NoticeDetailScreenProps {
  noticeId: string;
  /** 공고 목록에서 고른 신청대상·지역. 신청대상은 처음 보는 유형, 지역은 주택 탭 순서에 쓴다 */
  filterContext?: FilterContext;
  /** 처음 열 탭. 신청 관리 「공고 일정 보기」·「신청할 주택 변경」이 쓴다(-795). 없으면 내 분석 */
  initialTab?: DetailTabKey;
}

const EMPTY_FILTER_CONTEXT: FilterContext = { applicantTypes: [], regions: [] };

/**
 * 공고 상세(02). Figma '06 최종 Wireframes' 섹션 `721:755`의 확정 화면.
 * 순서: 공고 요약 → 히어로 카드 → 탭 → 「내 분석」 → 주택 → 일정 → 공고 정보.
 * 네 영역을 한 스크롤에 이어 붙이고, 탭은 그 영역으로 가는 바로가기다(S15P31A303-463).
 * 데이터 요청은 이 화면에서 모두 시작하고, 일별 상태는 `hooks/`의 훅이 맡는다.
 */
export function NoticeDetailScreen({
  noticeId,
  filterContext = EMPTY_FILTER_CONTEXT,
  initialTab,
}: NoticeDetailScreenProps) {
  const insets = useSafeAreaInsets();
  const [scenario, setScenario] = useState<MockAssessmentScenarioKey>('ready');
  const detail = useNoticeDetail(noticeId, scenario, filterContext.applicantTypes);
  const { summary, analysis, selectedTrack } = detail;
  const conditionsRequest = useConditions(selectedTrack?.assessmentId ?? null, scenario);
  const rankingRequest = useRanking(selectedTrack?.assessmentId ?? null, scenario);
  const selectionMethods = useSelectionMethods(noticeId, scenario).data;
  const noticeInfoRequest = useNoticeInfo(noticeId);
  const evidenceSheet = useNoticeEvidenceSheet(noticeId, selectedTrack?.assessmentId ?? null);
  const multipleApplication = useNoticeMultipleApplication(
    noticeId,
    evidenceSheet.openEvidenceSubject,
  );
  const noticeInfo = noticeInfoRequest.data;
  const noticeScheduleRequest = useNoticeSchedule(noticeId, selectedTrack?.trackId ?? null);
  // 주택 탭은 지금 보는 신청 구분에 배정된 주택만 보여 준다. 판정이 없어 모르면 전체.
  const applicantType = selectedTrack?.applicantType ?? null;
  const recruitUnitsRequest = useRecruitUnits(noticeId, selectedTrack?.trackId ?? null);
  // 주택 탭은 공고의 주택을 모두 보이고 내 유형 모집이 없는 주택을 아래에 접는다(-766). 신청 구분을 모르면 같은 요청이다
  const allRecruitUnitsRequest = useRecruitUnits(noticeId, null);
  // 저장한 주택(F1 saved, -594). 주택 탭에서 그 단지 카드를 맨 위에 띠와 함께 보인다.
  // 단지 위치(A28)는 부가 정보라 실패해도 주택 목록을 막지 않고 칸만 뺀다.
  const complexesRequest = useNoticeComplexes(noticeId);
  const toast = useDetailToast(detail.toastMessage, detail.hideToast);
  // 상단 스크랩(-778). 목록·검색 카드와 같은 훅이라 한쪽에서 바꾸면 다른 쪽도 같다.
  const bookmark = useNoticeBookmark(toast.setScrapMessage);
  const { setLinkErrorMessage } = toast;
  const { saveDirectCheck } = useDirectChecks(selectedTrack?.assessmentId ?? null, scenario, () =>
    toast.setDirectCheckMessage('저장하지 못했어요. 체크를 되돌렸어요.'),
  );
  const questions = useNoticeQuestions(
    noticeId,
    analysis?.assessmentState === 'JUDGED',
    scenario,
    selectedTrack?.trackId ?? null,
    toast.setQuestionMessage,
  );
  const selectedMethod =
    selectionMethods?.tracks.find((method) => method.trackId === selectedTrack?.trackId) ?? null;
  // 판정이 없을 때 보여 줄 선정 방식: 기본 경로 → 공고의 첫 경로
  const noticeMethod =
    selectionMethods?.tracks.find((method) => method.trackId === analysis?.defaultTrack?.trackId) ??
    selectionMethods?.tracks[0] ??
    null;
  const hasStickyBar = analysis?.assessmentState === 'JUDGED' && selectedTrack !== null;
  const {
    scrollRef,
    activeTab,
    isTabsStuck,
    isStickyBarVisible,
    handleScroll,
    handleScrollBeginDrag,
    handleTabPress,
    handleSectionLayout,
    handleTabsLayout,
    handleTabBodyLayout,
    handleTrackCardLayout,
    handleStickyBarLayout,
  } = useSectionScroll(hasStickyBar);
  const [bottomBarHeight, setBottomBarHeight] = useState(0);
  // 처음 열 탭: 그 영역을 잰 뒤 옮긴다. 영역 높이를 재면 다시 그려져 그때 다시 시도한다.
  // 옮긴 뒤 위 영역 내용이 늦게 와 목표가 밀리는 건 useSectionScroll이 따라가며 맞춘다(-819).
  const isInitialTabAppliedRef = useRef(initialTab === undefined || initialTab === 'analysis');
  useEffect(() => {
    if (!isInitialTabAppliedRef.current && initialTab && handleTabPress(initialTab)) {
      isInitialTabAppliedRef.current = true;
    }
  });

  function handleBackPress() {
    // 주소로 바로 들어온 경우(웹 새로고침 등)에는 돌아갈 화면이 없어 공고 목록으로 보낸다.
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace('/announcements');
    }
  }

  // 카카오톡 공유(-564). 친구·채팅방 고르기는 카카오 화면에서 한다. 웹·Expo Go는 SDK가 없어 안내만 한다.
  function handleSharePress() {
    if (!summary) {
      return;
    }
    shareNoticeToKakaoTalk(summary)
      .then((result) => {
        if (result === 'unsupported') {
          toast.setShareMessage('앱에서만 공유할 수 있어요.');
        }
      })
      .catch(() => toast.setShareMessage('카카오톡으로 공유하지 못했어요'));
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

  function handleRecruitUnitPress(unitId: string) {
    const trackParams = selectedTrack
      ? { trackId: selectedTrack.trackId, applicantType: selectedTrack.applicantType }
      : {};
    router.push({
      pathname: '/announcements/[id]/houses/[unitId]',
      params: { id: noticeId, unitId, ...trackParams },
    });
  }

  /**
   * 공고 정보 탭의 첨부를 받는다(-758). 열 때마다 A9로 새 서명 주소를 받아 브라우저로 연다. 뷰어로 여는 PDF도
   * 파일 그대로 받는다(앱 안에서 보기는 아래 「공고 원문 보기」가 맡는다). 기관 원문뿐인 파일(`EXTERNAL_LINK`)이나
   * 서명 주소로 열 수 없는 파일은 기관 원문을 연다.
   */
  async function handleNoticeFileDownload(file: NoticeFileTarget) {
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

  const shortResult =
    selectedTrack?.rank?.state === 'RANKED' && selectedTrack.rank.value !== null
      ? `예상 ${selectedTrack.rank.value}순위`
      : selectedTrack
        ? getTrackSummary(selectedTrack)
        : null;
  const isAnalysisReady = analysis?.assessmentState === 'JUDGED';

  function handleSummaryRetryPress() {
    detail.reloadSummary();
    detail.reloadAnalysis();
  }

  // 공고 정보 탭. 판정과 무관해 판정 상태와 상관없이 그대로 보인다.
  const noticeTabContent = noticeInfo ? (
    <NoticeInfoTab
      info={noticeInfo}
      onFileDownload={handleNoticeFileDownload}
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
  // 일정 탭. 공고 정보 탭처럼 판정 상태와 상관없이 보인다.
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
  // 주택 탭. 신청 유형을 바꾸면 그 신청 구분 기준으로 다시 불러온다. 전체 목록을 못 받았으면 내 유형 목록만 보인다.
  const isAllUnitsSettled =
    allRecruitUnitsRequest.data !== null || allRecruitUnitsRequest.error !== null;
  // 목록에서 고른 지역의 단지·주택을 맨 위로 올린다(-327).
  function sortListByRegions(response: RecruitUnitsResponse): RecruitUnitsResponse {
    return { ...response, units: sortUnitsByRegions(response.units, filterContext.regions) };
  }
  const housingTabContent =
    recruitUnitsRequest.data && isAllUnitsSettled ? (
      <HousingTab
        noticeId={noticeId}
        trackId={selectedTrack?.trackId ?? null}
        allList={sortListByRegions(allRecruitUnitsRequest.data ?? recruitUnitsRequest.data)}
        offeredList={
          selectedTrack && allRecruitUnitsRequest.data
            ? sortListByRegions(recruitUnitsRequest.data)
            : null
        }
        applicantTypeLabel={applicantType ? getApplicantTypeLabel(applicantType) : null}
        applicantType={applicantType}
        onUnitPress={handleRecruitUnitPress}
        complexes={complexesRequest.data?.complexes ?? []}
        onMessage={toast.setLikeMessage}
      />
    ) : recruitUnitsRequest.error ? (
      <ErrorState
        error={recruitUnitsRequest.error}
        onRetryPress={recruitUnitsRequest.reload}
        size="inline"
      />
    ) : (
      <ActivityIndicator color={colors.textAccent} />
    );

  return (
    <View style={[styles.container, { paddingTop: insets.top }]}>
      <DetailTopBar
        onBackPress={handleBackPress}
        onSharePress={summary ? handleSharePress : undefined}
        onScrapPress={
          summary ? () => bookmark.toggleBookmark(summary.noticeId, summary.bookmarked) : undefined
        }
        isScrapped={summary?.bookmarked ?? false}
        isScrapPending={summary ? bookmark.isPending(summary.noticeId) : false}
      />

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
        <View style={styles.scrollArea}>
          <ScrollView
            ref={scrollRef}
            contentContainerStyle={styles.scrollContent}
            onScroll={handleScroll}
            onScrollBeginDrag={handleScrollBeginDrag}
            scrollEventThrottle={16}
          >
            <NoticeSummarySection
              summary={summary}
              statusTrailing={
                <ApplicationRecordChip
                  noticeId={noticeId}
                  noticeTitle={summary.title}
                  onSaveError={() =>
                    toast.setRecordMessage('저장하지 못했어요. 잠시 후 다시 시도해 주세요.')
                  }
                />
              }
            />
            <View>{analysis ? <AssessmentHeroCard copy={getHeroCopy(analysis)} /> : null}</View>
            <View style={styles.switcher}>
              <MockScenarioSwitcher
                title="개발용 · 판정 상태"
                scenarios={mockAssessmentScenarios}
                activeScenario={scenario}
                onScenarioChange={setScenario}
                style={styles.mockScenarioSwitcher}
              />
              {questions.mockGroupSwitcher}
            </View>
            {/* 제자리 탭. 스크롤이 이 위치를 지나면 아래 고정 탭이 화면 위에 대신 뜬다. */}
            <View style={styles.tabs} onLayout={handleTabsLayout}>
              <DetailTabs activeTab={activeTab} onTabChange={handleTabPress} />
            </View>
            <View style={styles.tabBody} onLayout={handleTabBodyLayout}>
              <View onLayout={(event) => handleSectionLayout('analysis', event)}>
                <MyAssessmentSection
                  analysis={analysis}
                  analysisError={detail.analysisError}
                  selectedTrack={selectedTrack}
                  conditionsRequest={conditionsRequest}
                  rankingRequest={rankingRequest}
                  selectedMethod={selectedMethod}
                  noticeMethod={noticeMethod}
                  questionEntryCard={questions.entryCard}
                  onTrackCardLayout={handleTrackCardLayout}
                  onTrackChangePress={detail.openChangeSheet}
                  onInputPress={questions.openLinkActionQuestions}
                  // 공고문 파일이 없는 공고는 「공고문에서 확인하기」를 두지 않는다(-813)
                  onEvidencePress={
                    summary?.noticeFileId ? evidenceSheet.openTargetEvidence : undefined
                  }
                  onDirectCheckChange={saveDirectCheck}
                  onNoticeOpenPress={handleNoticeOpenPress}
                  onAnalysisRetryPress={detail.reloadAnalysis}
                />
                {/* 중복신청 안내(B14, DUP-01). 순위·가점 아래. 판정 결과·신청 버튼은 바꾸지 않는다. */}
                {multipleApplication.section}
              </View>
              <View style={styles.sectionDivider} />
              <View onLayout={(event) => handleSectionLayout('houses', event)}>
                {housingTabContent}
              </View>
              <View style={styles.sectionDivider} />
              <View onLayout={(event) => handleSectionLayout('schedule', event)}>
                {scheduleTabContent}
              </View>
              <View style={styles.sectionDivider} />
              <View onLayout={(event) => handleSectionLayout('notice', event)}>
                {noticeTabContent}
              </View>
            </View>
          </ScrollView>
          {/*
          고정 탭은 스크롤 밖에 따로 띄운다. 스크롤 안(stickyHeaderIndices)에 두면 안드로이드에서
          스크롤이 미끄러지는 동안 탭 터치를 스크롤이 '멈추기'로 가져가 탭이 눌리지 않는다.
        */}
          {isTabsStuck ? (
            <View style={styles.stuckHeader}>
              <DetailTabs activeTab={activeTab} onTabChange={handleTabPress} />
              {/* 주택·일정도 고른 신청 유형 기준이라, 신청 유형 카드를 지나면 아래 영역에서도 계속 띄운다. */}
              {isAnalysisReady && isStickyBarVisible && selectedTrack ? (
                <View onLayout={handleStickyBarLayout}>
                  <StickyTrackBar
                    trackName={getTrackName(selectedTrack)}
                    shortResult={shortResult}
                    onChangePress={detail.openChangeSheet}
                  />
                </View>
              ) : null}
            </View>
          ) : null}
        </View>
      )}

      {summary ? (
        <DetailBottomBar
          bottomInset={insets.bottom}
          isNoticeOpenDisabled={!summary.noticeFileId && !summary.applyUrl}
          applyLabel={getNoticeApplyButtonLabel(summary.receipt.status, summary.agency)}
          isApplyDisabled={!summary.applyUrl}
          onNoticeOpenPress={handleNoticeOpenPress}
          onApplyPress={handleApplyPress}
          onLayout={(event) => setBottomBarHeight(event.nativeEvent.layout.height)}
        />
      ) : null}

      {toast.toastMessage ? (
        <Toast
          message={toast.toastMessage}
          bottomOffset={bottomBarHeight + spacing[12]}
          onHide={toast.hideToast}
        />
      ) : null}

      {questions.sheet}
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

      {multipleApplication.sheet}
      {evidenceSheet.sheet}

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
  centered: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing[12],
    paddingHorizontal: spacing[40],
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
  mockScenarioSwitcher: {
    marginTop: 0,
    marginHorizontal: spacing[20],
  },
  scrollArea: {
    flex: 1,
  },
  tabs: {
    backgroundColor: colors.surface,
  },
  // 스크롤 위에 겹쳐 띄우는 고정 탭(+ 신청 유형 바).
  stuckHeader: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    backgroundColor: colors.surface,
  },
  tabBody: {
    paddingHorizontal: spacing[20],
    paddingTop: TAB_BODY_PADDING_TOP,
  },
  // 영역 사이 8px 회색 띠. 좌우 여백까지 꽉 채운다.
  sectionDivider: {
    height: SECTION_DIVIDER_HEIGHT,
    marginVertical: SECTION_DIVIDER_MARGIN,
    marginHorizontal: -spacing[20],
    backgroundColor: colors.bgSubtle,
  },
});

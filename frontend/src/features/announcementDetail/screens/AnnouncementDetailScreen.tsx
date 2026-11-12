import { Image } from 'expo-image';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useRef, useState, type ReactNode } from 'react';
import {
  ActivityIndicator,
  Linking,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  type LayoutChangeEvent,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button } from '@/components/Button';
import { ErrorState } from '@/components/ErrorState';
import { MockScenarioSwitcher } from '@/components/MockScenarioSwitcher';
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
import { NoticeMultipleApplicationSection } from '@/features/multipleApplication/components/NoticeMultipleApplicationSection';
import { getEvidenceSubject, openApplicationDetail } from '@/features/multipleApplication/evidence';
import { useNoticeLines } from '@/features/multipleApplication/hooks';
import { colors } from '@/theme/colors';
import { fineSpacing, radius, sizes, spacing } from '@/theme/spacing';
import { textStyles } from '@/theme/typography';

import { getFileAccess } from '../api';
import { AnalysisHeroCard } from '../components/AnalysisHeroCard';
import { AnalysisStatePanel } from '../components/AnalysisStatePanel';
import { AnnouncementSummarySection } from '../components/AnnouncementSummarySection';
import { DetailTabs, type DetailTabKey } from '../components/DetailTabs';
import { JourneyArea } from '../components/JourneyArea';
import { NoMatchConfirmDialog } from '../components/NoMatchConfirmDialog';
import { HousingTab } from '../components/housing/HousingTab';
import { NoticeInfoTab, type NoticeFileTarget } from '../components/noticeInfo/NoticeInfoTab';
import { ScheduleTab } from '../components/schedule/ScheduleTab';
import { StickyTrackBar } from '../components/StickyTrackBar';
import { Toast } from '@/components/Toast';
import { TrackCard } from '../components/TrackCard';
import { TrackIdentificationBlock } from '../components/TrackIdentificationBlock';
import { TrackSelectSheet } from '../components/TrackSelectSheet';
import { type FilterContext, sortUnitsByRegions } from '../filterContext';
import { useAnnouncementDetail } from '../hooks/useAnnouncementDetail';
import { shareNoticeToKakaoTalk } from '../kakaoShare';
import { useConditions } from '../hooks/useConditions';
import { useDirectChecks } from '../hooks/useDirectChecks';
import { useHousingUnits } from '../hooks/useHousingUnits';
import { useSavedRecruitUnit } from '../hooks/useSavedRecruitUnit';
import { useNoticeComplexes } from '../hooks/useNoticeComplexes';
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
import { mockAnalysisScenarios, type MockAnalysisScenarioKey } from '../mocks';
import { findVisibleSection, getSectionTops, type SectionHeights } from '../sectionScroll';
import type { LinkAction } from '../types';

/** 탭으로 영역에 갔을 때 영역 시작과 위에 붙은 탭 사이 간격. */
const SECTION_SCROLL_GAP = spacing[16];
/** 고정 유형 바(위아래 8px + 변경 버튼 한 줄)를 아직 재지 못했을 때 쓰는 높이. */
const STICKY_BAR_ESTIMATED_HEIGHT = 52;
/** 탭으로 이동할 때 목표 위치에 '도착했다'고 보는 오차(px). */
const ARRIVAL_TOLERANCE = 2;
/** 영역들을 감싼 칸(tabBody) 위 여백. 첫 영역(내 분석)의 시작 위치다. */
const TAB_BODY_PADDING_TOP = spacing[24];
/** 영역 사이 회색 띠 높이와 위아래 여백. */
const SECTION_DIVIDER_HEIGHT = spacing[8];
const SECTION_DIVIDER_MARGIN = spacing[32];
/** 한 영역 끝에서 다음 영역 시작까지 거리. */
const SECTION_GAP = SECTION_DIVIDER_HEIGHT + SECTION_DIVIDER_MARGIN * 2;

/** 누른 탭과 그 영역으로 가는 스크롤 목표. arrivedY는 도착한 위치(도착 전 null). */
interface PressedTab {
  tab: DetailTabKey;
  targetY: number;
  arrivedY: number | null;
}

interface AnnouncementDetailScreenProps {
  noticeId: string;
  /** 공고 목록에서 고른 신청대상·지역. 신청대상은 처음 보는 유형, 지역은 주택 탭 순서에 쓴다 */
  filterContext?: FilterContext;
}

const EMPTY_FILTER_CONTEXT: FilterContext = { applicantTypes: [], regions: [] };

/**
 * 공고 상세(02). Figma '06 최종 Wireframes' 섹션 `721:755`의 확정 화면.
 * 순서: 공고 요약 → 히어로 카드 → 탭 → 「내 분석」 → 주택 → 일정·서류 → 공고 정보.
 * 네 영역을 한 스크롤에 이어 붙이고, 탭은 그 영역으로 가는 바로가기다(S15P31A303-463).
 */
export function AnnouncementDetailScreen({
  noticeId,
  filterContext = EMPTY_FILTER_CONTEXT,
}: AnnouncementDetailScreenProps) {
  const insets = useSafeAreaInsets();
  const scrollRef = useRef<ScrollView>(null);
  // 마지막 스크롤 위치. 탭을 누를 때 미끄러지던 스크롤을 그 자리에서 멈추는 데 쓴다.
  const lastScrollYRef = useRef(0);
  // 스크롤 위치로 고른 영역. 탭을 누르면 그 영역에 도착한 뒤 다시 움직일 때까지 누른 탭을 선택 상태로 둔다
  // (마지막 영역이 짧아 맨 위까지 못 올라와도 누른 탭이 보이게).
  const [visibleSection, setVisibleSection] = useState<DetailTabKey>('analysis');
  const [pressedTab, setPressedTab] = useState<PressedTab | null>(null);
  const activeTab = pressedTab?.tab ?? visibleSection;
  const [sectionHeights, setSectionHeights] = useState<SectionHeights>({});
  const sectionTops = getSectionTops(sectionHeights, TAB_BODY_PADDING_TOP, SECTION_GAP);
  const [scenario, setScenario] = useState<MockAnalysisScenarioKey>('ready');
  const detail = useAnnouncementDetail(noticeId, scenario, filterContext.applicantTypes);
  const { summary, analysis, selectedTrack } = detail;
  const conditionsRequest = useConditions(selectedTrack?.assessmentId ?? null, scenario);
  const rankingRequest = useRanking(selectedTrack?.assessmentId ?? null, scenario);
  const selectionMethods = useSelectionMethods(noticeId, scenario).data;
  const noticeInfoRequest = useNoticeInfo(noticeId);
  const multipleApplicationLines = useNoticeLines(noticeId);
  const noticeInfo = noticeInfoRequest.data;
  const noticeScheduleRequest = useNoticeSchedule(noticeId, selectedTrack?.trackId ?? null);
  // 주택 탭은 지금 보는 신청 구분에 배정된 주택만 보여 준다. 판정이 없어 모르면 전체.
  const applicantType = selectedTrack?.applicantType ?? null;
  const housingUnitsRequest = useHousingUnits(noticeId, selectedTrack?.trackId ?? null);
  // 저장한 주택(F1 saved, -594). 주택 탭에서 그 단지 카드를 맨 위에 띠와 함께 보인다.
  const savedRecruitUnitId = useSavedRecruitUnit(noticeId, selectedTrack?.trackId ?? null);
  // 단지 위치(A28)는 부가 정보라 실패해도 주택 목록을 막지 않고 칸만 뺀다.
  const complexesRequest = useNoticeComplexes(noticeId);
  const [linkErrorMessage, setLinkErrorMessage] = useState<string | null>(null);
  const [shareMessage, setShareMessage] = useState<string | null>(null);
  const [questionMessage, setQuestionMessage] = useState<string | null>(null);
  // 찜 하트·입구 줄 안내(-593)
  const [likeMessage, setLikeMessage] = useState<string | null>(null);
  const [directCheckMessage, setDirectCheckMessage] = useState<string | null>(null);
  const { saveDirectCheck } = useDirectChecks(selectedTrack?.assessmentId ?? null, scenario, () =>
    setDirectCheckMessage('저장하지 못했어요. 체크를 되돌렸어요.'),
  );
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
  // 제자리 탭의 위치. 스크롤이 이 위치를 지나면 화면 위에 고정 탭을 띄운다.
  const [tabsTop, setTabsTop] = useState(0);
  const [isTabsStuck, setIsTabsStuck] = useState(false);
  // 고정 유형 바 높이. 한 번 뜬 뒤 잰 값을 쓰고, 그 전에는 어림값을 쓴다.
  const [stickyBarHeight, setStickyBarHeight] = useState(STICKY_BAR_ESTIMATED_HEIGHT);
  const hasStickyBar = analysis?.assessmentState === 'JUDGED' && selectedTrack !== null;
  const [bottomBarHeight, setBottomBarHeight] = useState(0);

  function handleScroll(event: NativeSyntheticEvent<NativeScrollEvent>) {
    const { contentOffset, contentSize, layoutMeasurement } = event.nativeEvent;
    const scrollY = contentOffset.y;
    lastScrollYRef.current = scrollY;
    const isPastTabs = tabsTop > 0 && scrollY >= tabsTop;
    if (isPastTabs !== isTabsStuck) {
      setIsTabsStuck(isPastTabs);
    }
    const isPastCard =
      trackCardBottom > 0 && scrollY + sizes.detailTabHeight > tabBodyTop + trackCardBottom;
    if (isPastCard !== isStickyBarVisible) {
      setIsStickyBarVisible(isPastCard);
    }
    // 위에 붙은 탭 바로 아래를 기준선으로, 그 선을 지난 영역을 지금 보이는 영역으로 본다.
    // 영역 위치는 tabBody 기준이라 기준선도 tabBody 기준으로 바꾼다.
    const isAtBottom = scrollY + layoutMeasurement.height >= contentSize.height - 1;
    const nextSection = findVisibleSection(
      sectionTops,
      scrollY +
        sizes.detailTabHeight +
        (isPastCard && hasStickyBar ? stickyBarHeight : 0) +
        SECTION_SCROLL_GAP +
        spacing[8] -
        tabBodyTop,
      isAtBottom,
    );
    if (nextSection !== visibleSection) {
      setVisibleSection(nextSection);
    }
    updatePressedTab(scrollY, isAtBottom);
  }

  // 누른 탭 유지: 목표 위치(또는 맨 아래)에 도착하면 그 위치를 적어 두고, 거기서 움직이면 풀어 준다.
  // 손으로 끌기(onScrollBeginDrag)가 없는 웹 휠 스크롤에서도 풀리게 하려는 것이다.
  function updatePressedTab(scrollY: number, isAtBottom: boolean) {
    if (pressedTab === null) {
      return;
    }
    if (pressedTab.arrivedY === null) {
      if (Math.abs(scrollY - pressedTab.targetY) <= ARRIVAL_TOLERANCE || isAtBottom) {
        setPressedTab({ ...pressedTab, arrivedY: scrollY });
      }
    } else if (Math.abs(scrollY - pressedTab.arrivedY) > ARRIVAL_TOLERANCE) {
      setPressedTab(null);
    }
  }

  // 영역 높이를 재 두고 시작 위치는 높이로 계산한다(tabBody 기준).
  // 웹 onLayout은 크기가 바뀔 때만 불려 y를 저장하면 앞 영역이 바뀐 뒤 옛 위치가 남는다(S15P31A303-616).
  function handleSectionLayout(section: DetailTabKey, event: LayoutChangeEvent) {
    const height = event.nativeEvent.layout.height;
    setSectionHeights((previous) =>
      previous[section] === height ? previous : { ...previous, [section]: height },
    );
  }

  // 탭 = 영역 바로가기. 영역 시작이 위에 붙은 탭 바로 아래에 오도록 스크롤한다.
  function handleTabPress(tab: DetailTabKey) {
    const top = sectionTops[tab];
    if (top === undefined) {
      return;
    }
    // 영역 제목이 탭에 붙지 않도록 탭 아래로 조금(16px) 띄운다.
    // 내 분석 아래 영역에 도착하면 고정 유형 바도 떠 있으므로 그 높이만큼 더 띄운다.
    const headerHeight =
      sizes.detailTabHeight + (tab !== 'analysis' && hasStickyBar ? stickyBarHeight : 0);
    const targetY = Math.max(0, tabBodyTop + top - headerHeight - SECTION_SCROLL_GAP);
    setPressedTab({ tab, targetY, arrivedY: null });
    // 스크롤이 아직 미끄러지는 중이면(안드로이드 관성) 이동 명령이 남은 관성에 덮여 제자리에 남는다.
    // 지금 위치로 한 번 멈춘 뒤 다음 프레임에 목표로 움직인다.
    scrollRef.current?.scrollTo({ y: lastScrollYRef.current, animated: false });
    requestAnimationFrame(() => {
      scrollRef.current?.scrollTo({ y: targetY, animated: true });
    });
  }

  // 손으로 다시 끌기 시작하면 스크롤 위치로 탭을 고른다.
  function handleScrollBeginDrag() {
    setPressedTab(null);
  }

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
          setShareMessage('앱에서만 공유할 수 있어요.');
        }
      })
      .catch(() => setShareMessage('카카오톡으로 공유하지 못했어요'));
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
          onDirectCheckChange={(condition, checked) =>
            saveDirectCheck(condition.conditionId, checked)
          }
          onNoticeOpen={handleNoticeOpenPress}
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
      noticeId={noticeId}
      trackId={selectedTrack?.trackId ?? null}
      list={{
        ...housingUnitsRequest.data,
        // 목록에서 고른 지역의 단지·주택을 맨 위로 올린다(-327).
        units: sortUnitsByRegions(housingUnitsRequest.data.units, filterContext.regions),
      }}
      applicantTypeLabel={applicantType ? getApplicantTypeLabel(applicantType) : null}
      onUnitPress={handleHousingUnitPress}
      complexes={complexesRequest.data?.complexes ?? []}
      onMessage={setLikeMessage}
      savedRecruitUnitId={savedRecruitUnitId}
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
  const toastMessage =
    detail.toastMessage ??
    linkErrorMessage ??
    shareMessage ??
    questionMessage ??
    likeMessage ??
    directCheckMessage;
  const { hideToast: hideDetailToast } = detail;
  // 토스트는 onHide가 바뀌면 타이머를 다시 거므로 같은 함수를 유지한다.
  const hideToast = useCallback(() => {
    hideDetailToast();
    setLinkErrorMessage(null);
    setShareMessage(null);
    setQuestionMessage(null);
    setLikeMessage(null);
    setDirectCheckMessage(null);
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
          <Image source={require('@/assets/icons/back.svg')} style={styles.topBarIcon} />
        </Pressable>
        {summary ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="카카오톡으로 공유"
            onPress={handleSharePress}
            style={styles.iconButton}
          >
            <Image source={require('@/assets/icons/share.svg')} style={styles.topBarIcon} />
          </Pressable>
        ) : null}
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
        <View style={styles.scrollArea}>
          <ScrollView
            ref={scrollRef}
            contentContainerStyle={styles.scrollContent}
            onScroll={handleScroll}
            onScrollBeginDrag={handleScrollBeginDrag}
            scrollEventThrottle={16}
          >
            <AnnouncementSummarySection summary={summary} />
            <View>{analysis ? <AnalysisHeroCard copy={getHeroCopy(analysis)} /> : null}</View>
            <View style={styles.switcher}>
              <MockScenarioSwitcher
                title="개발용 · 판정 상태"
                scenarios={mockAnalysisScenarios}
                activeScenario={scenario}
                onScenarioChange={setScenario}
                style={styles.mockScenarioSwitcher}
              />
              {scenario === 'allQuestions' ? (
                <MockQuestionGroupSwitcher onGroupPress={questionSheet.openQuestions} />
              ) : null}
            </View>
            {/* 제자리 탭. 스크롤이 이 위치를 지나면 아래 고정 탭이 화면 위에 대신 뜬다. */}
            <View style={styles.tabs} onLayout={(event) => setTabsTop(event.nativeEvent.layout.y)}>
              <DetailTabs activeTab={activeTab} onTabChange={handleTabPress} />
            </View>
            <View
              style={styles.tabBody}
              onLayout={(event) => setTabBodyTop(event.nativeEvent.layout.y)}
            >
              <View onLayout={(event) => handleSectionLayout('analysis', event)}>
                {analysisTabContent}
                {/* 중복신청 안내(B14, DUP-01). 순위·가점 아래. 판정 결과·신청 버튼은 바꾸지 않는다. */}
                <NoticeMultipleApplicationSection
                  lines={multipleApplicationLines}
                  onEvidencePress={(line) => setEvidenceSubject(getEvidenceSubject(line))}
                  onActionPress={openApplicationDetail}
                />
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
                <View onLayout={(event) => setStickyBarHeight(event.nativeEvent.layout.height)}>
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
    justifyContent: 'space-between',
    height: sizes.topAppBarHeight,
    // 오른쪽 공유 버튼은 공고 탭의 검색 버튼과 같은 위치에 둔다.
    paddingLeft: spacing[12],
    paddingRight: spacing[20],
  },
  iconButton: {
    alignItems: 'center',
    justifyContent: 'center',
    width: sizes.iconButton,
    height: sizes.iconButton,
    borderRadius: radius.full,
    padding: fineSpacing[6],
  },
  topBarIcon: {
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

import { router } from 'expo-router';
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import {
  ActivityIndicator,
  Animated,
  Easing,
  Linking,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Badge } from '@/components/Badge';
import { Button } from '@/components/Button';
import { ErrorState } from '@/components/ErrorState';
import { FadeInView } from '@/components/FadeInView';
import { LinkLabel } from '@/components/LinkLabel';
import { Toast } from '@/components/Toast';
import { TopBar } from '@/components/TopBar';
import { useChangeFade } from '@/hooks/useChangeFade';
import { useReduceMotion } from '@/hooks/useReduceMotion';
import { useRefetchOnFocus } from '@/hooks/useRefetchOnFocus';
import { colors } from '@/theme/colors';
import { sizes, spacing } from '@/theme/spacing';
import { textStyles } from '@/theme/typography';
import { getAsOfDate } from '@/utils/date';

import { DocumentChecklistPanel } from '@/features/documentCheck/components/DocumentChecklistPanel';
import { getReleaseDateText } from '@/features/multipleApplication/cardBar';
import { MultipleApplicationNoticeBar } from '@/features/multipleApplication/components/MultipleApplicationNoticeBar';
import { MultipleApplicationNoticeSheet } from '@/features/multipleApplication/components/MultipleApplicationNoticeSheet';
import { useMultipleApplicationEvidenceSheet } from '@/features/multipleApplication/hooks/useMultipleApplicationEvidenceSheet';
import { useApplicationNoticeBars } from '@/features/multipleApplication/hooks/useMultipleApplicationNotices';

import { getStatusBadgeLabel, isDocumentSubmittedShown } from '../cardText';
import { NowTaskBox } from '../components/NowTaskBox';
import { SubmitConfirmDialog } from '../components/SubmitConfirmDialog';
import { TaskTabs, type TaskTab } from '../components/TaskTabs';
import { UpcomingTaskList } from '../components/UpcomingTaskList';
import { useApplicationDetail, useReviewSubmission } from '../hooks/useApplicationDetail';
import { useDocumentProgress } from '../hooks/useDocumentProgress';
import { getGuideCopy } from '../nextTaskGuide';
import {
  getMethodLine,
  getNowTaskChip,
  getNowTaskDueText,
  getTaskDueText,
  getUpcomingTasks,
  pickNowTask,
} from '../nextTaskScreen';
import { applicationKeys } from '../queryKeys';

// 탭을 바꾸면 내용이 150ms 페이드로 나타난다(Figma 08 주석 ①). 가로로 밀지 않는다. 배지가 바뀔 때도 같다(④).
const TAB_FADE_DURATION = 150;
// 「제출했어요」 뒤 하단 버튼 줄이 아래로 내려가며 사라진다(주석 ④ 200ms). 버튼 줄 높이만큼 내린다.
const FOOTER_EXIT_DURATION = 200;
const FOOTER_EXIT_DISTANCE = 120;

interface NextTaskScreenProps {
  applicationId: string;
  /** 처음 열 탭. 일정 달력 서류 제출 줄·옛 서류 체크 주소는 「서류」로 연다 */
  initialTab?: TaskTab;
}

/**
 * 할 일 화면(Figma 08 「APP-02 진행 중 · 다음 할 일 → 할 일 화면 · 확정 (11/16)」 `2829:6848`, -804·-840).
 * 신청 관리 진행 중 카드의 「다음 할 일」 상자에서 들어온다. 기록 정보 B3, 다음 할 일 B17, 공고 정보 A14, 서류 진행률 B22.
 * 머리는 상태 배지 + 공고명. 지금 단계에 서류가 있으면 「할 일 | 서류 n/m」 탭을 두고, 서류 탭은 서류 목록(옛 서류 체크리스트)이다.
 * 서류 제출 단계는 아래에 「제출했어요」(B5)·「제출하러 가기」(A14 `applyUrl`)를 두고,
 * 「제출했어요」 뒤에는 배지가 「서류 제출 완료」가 되고 화면 아래에 「제출 기록 취소」가 생긴다.
 */
export function NextTaskScreen({ applicationId, initialTab = 'tasks' }: NextTaskScreenProps) {
  const insets = useSafeAreaInsets();
  const [activeTab, setActiveTab] = useState<TaskTab>(initialTab);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const { detailQuery, nextTasksQuery, noticeQuery } = useApplicationDetail(applicationId);
  const submission = useReviewSubmission(applicationId, (isSubmitted) =>
    setToastMessage(isSubmitted ? '제출 기록을 남겼어요' : '제출 기록을 지웠어요'),
  );
  const hideToast = useCallback(() => setToastMessage(null), []);

  useRefetchOnFocus(applicationKeys.nextTasks(applicationId));

  const detail = detailQuery.data;
  const nextTasks = nextTasksQuery.data;
  const notice = noticeQuery.data ?? null;
  const guide = nextTasks?.guide ?? null;
  const isSubmitStep = guide === 'SUBMIT_DOCUMENTS';
  const isSubmitted = detail ? isDocumentSubmittedShown(detail.status, guide) : false;
  const footer = useFooterExit(isSubmitStep);
  // 서류 준비 n / m(B22). 지금 단계에 체크할 서류가 없으면 null이라 서류 탭을 두지 않는다(-621·-649).
  const documentProgress = useDocumentProgress(applicationId);
  // 서류를 낸 뒤 화면(결과 발표 기다리기)은 탭 없이 할 일만 보인다(11/16 확정 시안 ④).
  const hasDocumentsTab = documentProgress !== null && !isSubmitted;
  const shownTab: TaskTab = hasDocumentsTab ? activeTab : 'tasks';
  // 중복신청 안내(B15). 카드와 같은 키를 써서 한 번만 받는다.
  const noticeBar = useApplicationNoticeBars().get(applicationId) ?? null;
  const noticeEvidence = useMultipleApplicationEvidenceSheet();
  const [isNoticeSheetOpen, setIsNoticeSheetOpen] = useState(false);
  const [isSubmitConfirmOpen, setIsSubmitConfirmOpen] = useState(false);
  const noticeId = detail?.noticeId ?? null;

  function openNoticeSchedule() {
    if (noticeId === null) {
      return;
    }
    router.push(`/announcements/${noticeId}?tab=schedule`);
  }

  // 「공고문에서 확인하기 ›」. 공고 상세로 보내지 않고 공고문 파일을 바로 연다(공고 상세 「공고문 보기」와 같다).
  // 파일이 없으면 기관 게시글을 열고, 둘 다 없으면 null이라 링크를 두지 않는다(11/16).
  const noticeDocumentPress = notice?.noticeFileId || notice?.applyUrl ? openNoticeDocument : null;

  function openNoticeDocument() {
    if (notice?.noticeFileId) {
      router.push({
        pathname: '/documents/[documentId]',
        params: { documentId: notice.noticeFileId },
      });
      return;
    }
    if (notice?.applyUrl) {
      Linking.openURL(notice.applyUrl).catch(() => setToastMessage('페이지를 열지 못했어요'));
    }
  }

  function openApplyUrl() {
    setIsSubmitConfirmOpen(false);
    const applyUrl = notice?.applyUrl;
    if (!applyUrl) {
      setToastMessage('신청 페이지 주소가 없어요. 공고 원문을 확인해 주세요.');
      return;
    }
    Linking.openURL(applyUrl).catch(() => setToastMessage('페이지를 열지 못했어요'));
  }

  // 서류를 내면 다른 공고 신청이 막히는 기록이면 먼저 알려 준다(시안 `2634:4298`).
  function handleSubmitPress() {
    if (noticeBar === null) {
      openApplyUrl();
      return;
    }
    setIsSubmitConfirmOpen(true);
  }

  let header: ReactNode = null;
  let tasksContent: ReactNode;
  if (detailQuery.isPending || nextTasksQuery.isPending) {
    tasksContent = (
      <View style={styles.loading}>
        <ActivityIndicator color={colors.textAccent} />
      </View>
    );
  } else if (detailQuery.isError) {
    tasksContent = <ErrorState error={detailQuery.error} onRetryPress={detailQuery.refetch} />;
  } else if (nextTasksQuery.isError) {
    tasksContent = (
      <ErrorState error={nextTasksQuery.error} onRetryPress={nextTasksQuery.refetch} />
    );
  } else if (detail && nextTasks) {
    const copy = getGuideCopy(nextTasks.guide, isSubmitted);
    const today = getAsOfDate(nextTasks.asOf);
    const nowTask = pickNowTask(nextTasks.guide, nextTasks.tasks, today);
    const currentTasks = nextTasks.tasks.filter((task) => task.current);
    // 당첨은 상자에 고른 공고 행동 하나(동호 선택 → 기한이 지나면 계약)를 그 이름·기한으로 보인다.
    const isTaskTitled = nextTasks.guide === 'SELECT_HOUSE_AND_CONTRACT' && nowTask !== null;
    const noticeName = detail.manualNotice?.name ?? notice?.title ?? '';

    header = (
      <View style={styles.header}>
        <View style={styles.badgeRow}>
          <FadingBadge label={getStatusBadgeLabel(detail.status, nextTasks.guide)} />
        </View>
        {noticeName !== '' && <Text style={styles.noticeName}>{noticeName}</Text>}
        {/* 중복 신청 경고는 탭과 관계없이 늘 보이게 탭 위에 둔다(11/16 확정 시안). */}
        {noticeBar !== null && (
          <View style={styles.noticeBar}>
            <MultipleApplicationNoticeBar
              bar={noticeBar}
              status={detail.status}
              onPress={() => setIsNoticeSheetOpen(true)}
            />
          </View>
        )}
      </View>
    );
    tasksContent = (
      <View style={styles.body}>
        {copy && (
          <NowTaskBox
            chip={getNowTaskChip(isTaskTitled ? nowTask.due : nextTasks.due, today)}
            title={isTaskTitled ? nowTask.title : copy.heading}
            dueText={isTaskTitled ? getTaskDueText(nowTask.due) : getNowTaskDueText(nextTasks.due)}
            methodText={getMethodLine(nowTask ?? currentTasks[0])}
          />
        )}
        <UpcomingTaskList
          title="이후 할 일"
          tasks={getUpcomingTasks(nextTasks.guide, nextTasks.tasks, nowTask, today)}
          onOpenNoticeDocument={noticeDocumentPress}
        />
        {noticeId !== null && (
          <Pressable
            accessibilityRole="button"
            hitSlop={spacing[8]}
            onPress={openNoticeSchedule}
            style={styles.scheduleLink}
          >
            <LinkLabel label="공고 전체 일정 보기" style={styles.scheduleLinkLabel} />
          </Pressable>
        )}
        {isSubmitted && (
          // 잘못 누른 「제출했어요」를 되돌린다. 기관에 낸 서류는 그대로라 화면 아래 작은 링크로 둔다(11/16).
          // 「제출했어요」 뒤에 나타날 때 페이드로 들어온다(주석 ④).
          <FadeInView isLifted={false} style={styles.cancelLink}>
            <Pressable
              accessibilityRole="button"
              disabled={submission.isSaving}
              hitSlop={spacing[8]}
              onPress={submission.cancel}
            >
              <Text style={styles.cancelLabel}>제출 기록 취소</Text>
            </Pressable>
          </FadeInView>
        )}
      </View>
    );
  }

  const documentLabel =
    documentProgress && documentProgress.total > 0
      ? `서류 ${documentProgress.prepared}/${documentProgress.total}`
      : '서류';

  return (
    <View style={[styles.container, { paddingTop: insets.top }]}>
      <TopBar title="할 일" onBackPress={() => router.back()} hasDivider={false} />
      {header}
      {hasDocumentsTab && (
        <View style={styles.tabs}>
          <TaskTabs activeTab={shownTab} documentLabel={documentLabel} onTabChange={setActiveTab} />
        </View>
      )}
      {/* 두 탭을 같이 두고 고른 탭만 보여 탭마다 스크롤 위치를 기억한다(주석 ①). */}
      <TabPane isActive={shownTab === 'tasks'}>{tasksContent}</TabPane>
      {hasDocumentsTab && (
        <TabPane isActive={shownTab === 'documents'}>
          <DocumentChecklistPanel applicationId={applicationId} onToast={setToastMessage} />
        </TabPane>
      )}
      {footer.isShown && (
        <Animated.View
          style={[
            styles.footer,
            { paddingBottom: insets.bottom + spacing[16] },
            { transform: [{ translateY: footer.translateY }] },
          ]}
        >
          <View style={styles.footerButton}>
            <Button
              label="제출했어요"
              variant="light"
              isDisabled={submission.isSaving}
              onPress={submission.submit}
            />
          </View>
          <View style={styles.footerPrimary}>
            <Button label="제출하러 가기" onPress={handleSubmitPress} />
          </View>
        </Animated.View>
      )}
      {noticeEvidence.sheet}
      {isSubmitConfirmOpen && noticeBar !== null && (
        <SubmitConfirmDialog
          releaseDateText={getReleaseDateText(noticeBar.notice)}
          onDetailPress={() => {
            setIsSubmitConfirmOpen(false);
            setIsNoticeSheetOpen(true);
          }}
          onConfirm={openApplyUrl}
          onCancel={() => setIsSubmitConfirmOpen(false)}
        />
      )}
      {isNoticeSheetOpen && noticeBar !== null && (
        <MultipleApplicationNoticeSheet
          bar={noticeBar}
          status={detail?.status}
          onSourcePress={(bar) => {
            setIsNoticeSheetOpen(false);
            void noticeEvidence.openDocumentFor(bar.notice);
          }}
          onClose={() => setIsNoticeSheetOpen(false)}
        />
      )}
      {toastMessage && (
        <Toast
          message={toastMessage}
          bottomOffset={
            (isSubmitStep ? sizes.buttonLarge + spacing[32] : spacing[16]) + insets.bottom
          }
          onHide={hideToast}
        />
      )}
    </View>
  );
}

/** 상태 배지. 「서류 제출 대상 → 서류 제출 완료」처럼 바뀌면 페이드로 보인다(주석 ④). */
function FadingBadge({ label }: { label: string }) {
  const opacity = useChangeFade(label, TAB_FADE_DURATION);
  return (
    <Animated.View style={{ opacity }}>
      <Badge label={label} tone="info" />
    </Animated.View>
  );
}

/**
 * 하단 「제출했어요 | 제출하러 가기」 줄. 제출 단계가 끝나면 200ms 동안 아래로 내려가며 사라진다(주석 ④).
 * 처음부터 제출 단계가 아니면 그리지 않고, 「동작 줄이기」면 바로 없앤다.
 */
function useFooterExit(isVisible: boolean): { isShown: boolean; translateY: Animated.Value } {
  const isReduceMotion = useReduceMotion();
  const [translateY] = useState(() => new Animated.Value(0));
  const [wasVisible, setWasVisible] = useState(isVisible);
  const [isLeaving, setIsLeaving] = useState(false);
  // 보이던 줄이 사라져야 하면 렌더 중에 「내려가는 중」으로 바꾼다(StatusSteps와 같은 방식).
  if (wasVisible !== isVisible) {
    setWasVisible(isVisible);
    setIsLeaving(!isVisible && !isReduceMotion);
  }
  useEffect(() => {
    if (!isLeaving) {
      translateY.setValue(0);
      return;
    }
    const animation = Animated.timing(translateY, {
      toValue: FOOTER_EXIT_DISTANCE,
      duration: FOOTER_EXIT_DURATION,
      easing: Easing.in(Easing.cubic),
      useNativeDriver: true,
    });
    animation.start(({ finished }) => {
      if (finished) {
        setIsLeaving(false);
      }
    });
    return () => animation.stop();
  }, [isLeaving, translateY]);
  return { isShown: isVisible || isLeaving, translateY };
}

/** 탭 한 칸의 스크롤 영역. 고르지 않은 탭은 숨기고, 고르면 150ms 페이드로 보인다(「동작 줄이기」면 바로). */
function TabPane({ isActive, children }: { isActive: boolean; children: ReactNode }) {
  const isReduceMotion = useReduceMotion();
  const [opacity] = useState(() => new Animated.Value(1));
  const wasActive = useRef(isActive);
  useEffect(() => {
    if (isActive && !wasActive.current && !isReduceMotion) {
      opacity.setValue(0);
      Animated.timing(opacity, {
        toValue: 1,
        duration: TAB_FADE_DURATION,
        useNativeDriver: true,
      }).start();
    }
    wasActive.current = isActive;
  }, [isActive, isReduceMotion, opacity]);
  return (
    <Animated.View style={[styles.pane, !isActive && styles.hiddenPane, { opacity }]}>
      <ScrollView contentContainerStyle={styles.content}>{children}</ScrollView>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.surface,
  },
  header: {
    gap: spacing[8],
    paddingTop: spacing[8],
    paddingHorizontal: spacing[20],
    paddingBottom: spacing[16],
  },
  badgeRow: {
    flexDirection: 'row',
  },
  // Figma 공고명 20 Bold. 글자 스타일 표에 20이 없어 22 Bold에서 크기만 줄인다.
  noticeName: {
    ...textStyles.title22Bold,
    fontSize: 20,
    lineHeight: 28,
    color: colors.textPrimary,
  },
  noticeBar: {
    marginTop: spacing[8],
  },
  tabs: {
    paddingHorizontal: spacing[20],
  },
  pane: {
    flex: 1,
  },
  hiddenPane: {
    display: 'none',
  },
  content: {
    flexGrow: 1,
    paddingTop: spacing[20],
    paddingHorizontal: spacing[20],
    paddingBottom: spacing[32],
  },
  loading: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: spacing[40],
  },
  body: {
    gap: spacing[24],
  },
  scheduleLink: {
    alignSelf: 'flex-start',
  },
  // Figma 「공고 전체 일정 보기」 14 Bold
  scheduleLinkLabel: {
    ...textStyles.body14Bold,
  },
  cancelLink: {
    alignSelf: 'center',
    marginTop: spacing[8],
  },
  // Figma 「제출 기록 취소」 13 Bold 회색 밑줄
  cancelLabel: {
    ...textStyles.caption12Bold,
    fontSize: 13,
    color: colors.textSecondary,
    textDecorationLine: 'underline',
  },
  footer: {
    flexDirection: 'row',
    gap: spacing[8],
    paddingTop: spacing[12],
    paddingHorizontal: spacing[20],
    borderTopWidth: 1,
    borderTopColor: colors.border,
    backgroundColor: colors.surface,
  },
  footerButton: {
    flex: 1,
  },
  footerPrimary: {
    flex: 2,
  },
});

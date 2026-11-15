import { router } from 'expo-router';
import { useCallback, useState } from 'react';
import {
  ActivityIndicator,
  Linking,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button } from '@/components/Button';
import { ErrorState } from '@/components/ErrorState';
import { LinkLabel } from '@/components/LinkLabel';
import { Toast } from '@/components/Toast';
import { TopBar } from '@/components/TopBar';
import { useRefetchOnFocus } from '@/hooks/useRefetchOnFocus';
import { colors } from '@/theme/colors';
import { sizes, spacing } from '@/theme/spacing';
import { textStyles } from '@/theme/typography';
import { getAsOfDate } from '@/utils/date';
import { STATUS_LABELS } from '@/utils/statusFlow';

import { getReleaseDateText } from '@/features/multipleApplication/cardBar';
import { MultipleApplicationNoticeBar } from '@/features/multipleApplication/components/MultipleApplicationNoticeBar';
import { MultipleApplicationNoticeSheet } from '@/features/multipleApplication/components/MultipleApplicationNoticeSheet';
import { useMultipleApplicationEvidenceSheet } from '@/features/multipleApplication/hooks/useMultipleApplicationEvidenceSheet';
import { useApplicationNoticeBars } from '@/features/multipleApplication/hooks/useMultipleApplicationNotices';

import { NowTaskBox } from '../components/NowTaskBox';
import { SubmitConfirmDialog } from '../components/SubmitConfirmDialog';
import { UpcomingTaskList } from '../components/UpcomingTaskList';
import { getDocumentEntryLabel } from '../documentProgress';
import { useApplicationDetail, useReviewSubmission } from '../hooks/useApplicationDetail';
import { useDocumentProgress } from '../hooks/useDocumentProgress';
import { useHouseSearchChecklist } from '../hooks/useHouseSearchChecklist';
import { getGuideCopy } from '../nextTaskGuide';
import {
  getNowTaskChip,
  getNowTaskDueText,
  getNowTaskNote,
  getTaskStepText,
  getUpcomingTasks,
  showsTaskSteps,
  showsUpcomingList,
} from '../nextTaskScreen';
import { applicationKeys } from '../queryKeys';

interface NextTaskScreenProps {
  applicationId: string;
}

/**
 * 할 일 화면(Figma 08 `2648:4368`, S15P31A303-804). 신청 관리 진행 중 카드의 「다음 할 일」 상자에서 들어온다.
 * 기록 정보 B3, 다음 할 일 B17, 공고 정보 A14, 서류 진행률 B22를 부른다.
 * 서류 제출 단계는 아래에 「제출했어요」(B5)·「제출하러 가기」(A14 `applyUrl`)를 둔다.
 */
export function NextTaskScreen({ applicationId }: NextTaskScreenProps) {
  const insets = useSafeAreaInsets();
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const { detailQuery, nextTasksQuery, noticeQuery } = useApplicationDetail(applicationId);
  const submission = useReviewSubmission(applicationId);
  const hideToast = useCallback(() => setToastMessage(null), []);

  useRefetchOnFocus(applicationKeys.nextTasks(applicationId));

  const detail = detailQuery.data;
  const nextTasks = nextTasksQuery.data;
  const notice = noticeQuery.data ?? null;
  const isSubmitStep = nextTasks?.guide === 'SUBMIT_DOCUMENTS';
  // 서류 준비 n / m(B22). 이 화면은 서류 제출·당첨·물색형에서만 열리고 셋 다 서류 줄을 보일 수 있어 늘 받는다.
  // 지금 단계에 체크할 서류가 없으면 B22가 알려 줘서 줄이 숨는다(-621·-649).
  const documentProgress = useDocumentProgress(applicationId);
  // 물색형 할 일 체크. 올릴 API가 없어 기기에만 남는다(-804 계획서 「API」).
  const checklist = useHouseSearchChecklist(applicationId);
  // 중복신청 안내(B15). 카드와 같은 키를 써서 한 번만 받는다.
  const noticeBar = useApplicationNoticeBars().get(applicationId) ?? null;
  const noticeEvidence = useMultipleApplicationEvidenceSheet();
  const [isNoticeSheetOpen, setIsNoticeSheetOpen] = useState(false);
  const [isSubmitConfirmOpen, setIsSubmitConfirmOpen] = useState(false);
  const noticeId = detail?.noticeId ?? null;

  function openDocuments() {
    router.push({
      pathname: '/applications/[applicationId]/documents',
      params: { applicationId },
    });
  }

  function openNoticeTab(tab: 'schedule' | 'houses') {
    if (noticeId === null) {
      return;
    }
    router.push(`/announcements/${noticeId}?tab=${tab}`);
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

  let content;
  if (detailQuery.isPending || nextTasksQuery.isPending) {
    content = (
      <View style={styles.loading}>
        <ActivityIndicator color={colors.textAccent} />
      </View>
    );
  } else if (detailQuery.isError) {
    content = <ErrorState error={detailQuery.error} onRetryPress={detailQuery.refetch} />;
  } else if (nextTasksQuery.isError) {
    content = <ErrorState error={nextTasksQuery.error} onRetryPress={nextTasksQuery.refetch} />;
  } else if (detail && nextTasks) {
    const isSubmitted = detail.submissions.some((item) => item.stage === 'REVIEW');
    const copy = getGuideCopy(nextTasks.guide, isSubmitted);
    const today = getAsOfDate(nextTasks.asOf);
    const currentTasks = nextTasks.tasks.filter((task) => task.current);
    const dueLine =
      [getNowTaskDueText(nextTasks.due), currentTasks[0]?.methodText]
        .filter((part): part is string => !!part)
        .join(' · ') || null;
    // 당첨·물색형은 상자가 할 일을 여러 줄로 담고, 나머지는 안내 제목 한 줄이다.
    const isHouseSearch = nextTasks.guide === 'SEARCH_HOUSE';
    const steps = showsTaskSteps(nextTasks.guide)
      ? currentTasks.map((task) => ({
          key: task.taskKey,
          title: task.title,
          description: getTaskStepText(task),
          isChecked: isHouseSearch ? checklist.checked.includes(task.taskKey) : undefined,
        }))
      : [{ key: 'now', title: copy?.heading ?? '', description: dueLine }];
    const noticeName = detail.manualNotice?.name ?? notice?.title ?? '';

    content = (
      <View style={styles.body}>
        <Text style={styles.recordLine}>
          {[noticeName, STATUS_LABELS[detail.status]].filter(Boolean).join(' · ')}
        </Text>
        {copy && (
          <NowTaskBox
            chip={getNowTaskChip(nextTasks.due, today)}
            steps={steps}
            onToggleStep={isHouseSearch ? checklist.toggle : undefined}
            note={getNowTaskNote(nextTasks.guide) ?? copy.description}
            link={
              isHouseSearch && noticeId !== null
                ? { label: '지원 한도·조건 보기', onPress: () => openNoticeTab('houses') }
                : null
            }
            document={
              documentProgress
                ? {
                    label: getDocumentEntryLabel(documentProgress, isSubmitStep),
                    prepared: documentProgress.prepared,
                    total: documentProgress.total,
                    onPress: openDocuments,
                  }
                : null
            }
          />
        )}
        {noticeBar !== null && (
          <MultipleApplicationNoticeBar
            bar={noticeBar}
            status={detail.status}
            onPress={() => setIsNoticeSheetOpen(true)}
          />
        )}
        {showsUpcomingList(nextTasks.guide) && (
          <UpcomingTaskList
            title="이후 할 일"
            tasks={getUpcomingTasks(nextTasks.tasks)}
            onOpenNoticeDocument={noticeDocumentPress}
          />
        )}
        {noticeId !== null && (
          <Pressable
            accessibilityRole="button"
            hitSlop={spacing[8]}
            onPress={() => openNoticeTab('schedule')}
            style={styles.scheduleLink}
          >
            <LinkLabel label="공고 전체 일정 보기" style={styles.scheduleLinkLabel} />
          </Pressable>
        )}
      </View>
    );
  }

  return (
    <View style={[styles.container, { paddingTop: insets.top }]}>
      <TopBar title="할 일" onBackPress={() => router.back()} hasDivider={false} />
      <ScrollView contentContainerStyle={styles.content}>{content}</ScrollView>
      {isSubmitStep && (
        <View style={[styles.footer, { paddingBottom: insets.bottom + spacing[16] }]}>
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
        </View>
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

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.surface,
  },
  content: {
    flexGrow: 1,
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
  recordLine: {
    ...textStyles.body14Regular,
    color: colors.textSecondary,
  },
  scheduleLink: {
    alignSelf: 'flex-start',
  },
  scheduleLinkLabel: {
    ...textStyles.body16Bold,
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

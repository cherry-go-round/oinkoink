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

import { NowTaskBox } from '../components/NowTaskBox';
import { UpcomingTaskList } from '../components/UpcomingTaskList';
import { getDocumentEntryLabel } from '../documentProgress';
import { useApplicationDetail, useReviewSubmission } from '../hooks/useApplicationDetail';
import { useDocumentProgress } from '../hooks/useDocumentProgress';
import { getGuideCopy } from '../nextTaskGuide';
import { getNowTaskChip, getNowTaskDueText, getUpcomingTasks } from '../nextTaskScreen';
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
  // 서류 준비 n / m은 서류 단계에서만 받는다(명세 「신청 관리 호출 구성」, -621).
  const documentProgress = useDocumentProgress(applicationId, isSubmitStep);
  const noticeId = detail?.noticeId ?? null;

  function openDocuments() {
    router.push({
      pathname: '/applications/[applicationId]/documents',
      params: { applicationId },
    });
  }

  function openNoticeTab(tab: 'schedule' | 'notice') {
    if (noticeId === null) {
      return;
    }
    router.push(`/announcements/${noticeId}?tab=${tab}`);
  }

  function openApplyUrl() {
    const applyUrl = notice?.applyUrl;
    if (!applyUrl) {
      setToastMessage('신청 페이지 주소가 없어요. 공고 원문을 확인해 주세요.');
      return;
    }
    Linking.openURL(applyUrl).catch(() => setToastMessage('페이지를 열지 못했어요'));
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
    const currentTask = nextTasks.tasks.find((task) => task.current) ?? null;
    const dueLine =
      [getNowTaskDueText(nextTasks.due), currentTask?.methodText]
        .filter((part): part is string => !!part)
        .join(' · ') || null;
    const noticeName = detail.manualNotice?.name ?? notice?.title ?? '';

    content = (
      <View style={styles.body}>
        <Text style={styles.recordLine}>
          {[noticeName, STATUS_LABELS[detail.status]].filter(Boolean).join(' · ')}
        </Text>
        {copy && (
          <NowTaskBox
            chip={getNowTaskChip(nextTasks.due, today)}
            title={copy.heading}
            description={dueLine}
            note={copy.description}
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
        <UpcomingTaskList
          title="이후 할 일"
          tasks={getUpcomingTasks(nextTasks.tasks)}
          onOpenNoticeDocument={() => openNoticeTab('notice')}
        />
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
            <Button label="제출하러 가기" onPress={openApplyUrl} />
          </View>
        </View>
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

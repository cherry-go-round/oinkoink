import { router } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { DeleteConfirmDialog } from '@/components/DeleteConfirmDialog';
import { MultipleApplicationNoticeRow } from '@/features/multipleApplication/components/MultipleApplicationNoticeRow';
import { useMultipleApplicationEvidenceSheet } from '@/features/multipleApplication/hooks/useMultipleApplicationEvidenceSheet';
import { useApplicationNoticeLines } from '@/features/multipleApplication/hooks/useMultipleApplicationNotices';
import { ErrorState } from '@/components/ErrorState';
import { Toast } from '@/components/Toast';
import { TopBar } from '@/components/TopBar';
import { useRefetchOnFocus } from '@/hooks/useRefetchOnFocus';
import { colors } from '@/theme/colors';
import { sizes, spacing } from '@/theme/spacing';
import { textStyles } from '@/theme/typography';

import { ClosedRecordSection } from '../components/ClosedRecordSection';
import { ContractCelebrationSheet } from '../components/ContractCelebrationSheet';
import { CurrentStatusCard, type CurrentStatusCardHandle } from '../components/CurrentStatusCard';
import { DetailHeader } from '../components/DetailHeader';
import { NextTaskCard } from '../components/NextTaskCard';
import {
  useApplicationDetail,
  useDeleteApplication,
  useReviewSubmission,
} from '../hooks/useApplicationDetail';
import { useDocumentProgress } from '../hooks/useDocumentProgress';
import { useApplicationStatusEditor } from '../hooks/useHousingApplications';
import { applicationKeys } from '../queryKeys';

interface ApplicationDetailScreenProps {
  applicationId: string;
}

/**
 * 목록 종료 탭으로 돌아간다. 상세 아래 쌓인 화면 대신 탭 화면을 다시 보인다.
 * 기록을 지웠으면 목록이 「앱 기록을 삭제했어요.」 토스트를 띄운다.
 */
function goToClosedTab(isDeleted = false) {
  router.navigate({
    pathname: '/applications',
    params: isDeleted ? { scope: 'CLOSED', deleted: '1' } : { scope: 'CLOSED' },
  });
}

/**
 * 신청 상세 07-6(Figma 07 `985:1826` 등). 기록 정보 B3, 공고 정보 A14, 다음 할 일 B17을 따로 부른다.
 * 진행 단계 수정(B4)·제출했어요(B5)·제출 취소(B6) 뒤에는 상세·다음 할 일·목록을 다시 받는다.
 * B3 `completed`가 true면 과거 신청 상세(Figma `986:2286`)를 그린다: 확인된 이력·서류 기록(읽기 전용)·앱 기록 삭제(B7).
 */
export function ApplicationDetailScreen({ applicationId }: ApplicationDetailScreenProps) {
  const insets = useSafeAreaInsets();
  const statusCardRef = useRef<CurrentStatusCardHandle>(null);
  const [isCelebrating, setIsCelebrating] = useState(false);
  const [isDeleteDialogOpen, setIsDeleteDialogOpen] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const { detailQuery, nextTasksQuery, noticeQuery } = useApplicationDetail(applicationId);
  // 서류 준비 n / m은 B22로 받는다(명세 「신청 관리 호출 구성」, -621).
  const documentProgress = useDocumentProgress(applicationId);
  const isClosedRecord = detailQuery.data?.completed ?? false;
  const editor = useApplicationStatusEditor({
    onContractCompleted: () => setIsCelebrating(true),
    // 진행 중 기록을 종료하면 종료 탭으로 간다. 이미 종료한 기록의 사유만 바꾸면 이 화면에 남는다.
    onTerminated: () => {
      if (!isClosedRecord) {
        goToClosedTab();
      }
    },
  });
  const submission = useReviewSubmission(applicationId);
  const deletion = useDeleteApplication(applicationId, () => goToClosedTab(true));
  const hideToast = useCallback(() => setToastMessage(null), []);
  const noticeLine = useApplicationNoticeLines().get(applicationId) ?? null;
  const noticeEvidence = useMultipleApplicationEvidenceSheet();

  useRefetchOnFocus(applicationKeys.detail(applicationId));

  const detail = detailQuery.data;
  const notice = noticeQuery.data ?? null;
  const isSaving = editor.isSaving || submission.isSaving;
  const hasSaveError = editor.hasSaveError || submission.hasSaveError || deletion.hasDeleteError;

  let content;
  if (detailQuery.isPending) {
    content = (
      <View style={styles.loading}>
        <ActivityIndicator color={colors.textAccent} />
      </View>
    );
  } else if (detailQuery.isError) {
    content = <ErrorState error={detailQuery.error} onRetryPress={detailQuery.refetch} />;
  } else if (detail) {
    const isSubmitted = detail.submissions.some((submission) => submission.stage === 'REVIEW');
    content = (
      <View style={styles.body}>
        <DetailHeader detail={detail} notice={notice} />
        {noticeQuery.isError && (
          <RetryLine message="공고 정보를 불러오지 못했어요." onRetry={noticeQuery.refetch} />
        )}
        {hasSaveError && (
          <Text style={styles.saveError}>저장하지 못했어요. 잠시 후 다시 시도해 주세요.</Text>
        )}
        <CurrentStatusCard
          ref={statusCardRef}
          statusFlow={detail.statusFlow}
          status={detail.status}
          closedReason={detail.completed ? detail.terminationReason : undefined}
          isSaving={isSaving}
          onStatusChange={(status) => editor.changeStatus(applicationId, status)}
          onTerminate={(reason) => editor.terminate(applicationId, reason)}
        />
        {detail.completed && (
          <ClosedRecordSection
            closedReason={detail.terminationReason}
            documentProgress={documentProgress}
            isDeleting={deletion.isDeleting}
            // TODO: 입력 내용 수정 화면(B12·B13)이 생기면 연결한다(11/09 결정: 지금은 준비 중 안내).
            onEditPress={() => setToastMessage('입력 내용 수정은 준비 중이에요.')}
            onDeletePress={() => setIsDeleteDialogOpen(true)}
          />
        )}
        {!detail.completed && nextTasksQuery.isError && (
          <RetryLine message="다음 할 일을 불러오지 못했어요." onRetry={nextTasksQuery.refetch} />
        )}
        {!detail.completed && nextTasksQuery.data && (
          <NextTaskCard
            nextTasks={nextTasksQuery.data}
            isSubmitted={isSubmitted}
            isSaving={isSaving}
            onSubmit={submission.submit}
            onCancelSubmission={submission.cancel}
            onRegisterStatus={() => statusCardRef.current?.openMenu()}
            documentProgress={documentProgress}
            onOpenDocuments={() =>
              // 서류 체크리스트는 할 일 화면 「서류」 탭으로 합쳤다(-840). 이 화면은 -821에서 없앤다.
              router.push({
                pathname: '/applications/[applicationId]/tasks',
                params: { applicationId, tab: 'documents' },
              })
            }
          />
        )}
        {/* 중복신청 안내(B15). 진행 중 기록만 받는다. 상태 등록은 이 화면의 상태 수정 메뉴를 연다. */}
        {!detail.completed && noticeLine && (
          <MultipleApplicationNoticeRow
            line={noticeLine}
            onEvidencePress={noticeEvidence.openEvidence}
            onActionPress={() => statusCardRef.current?.openMenu()}
          />
        )}
      </View>
    );
  }

  const noticeTitle = detail?.manualNotice?.name ?? notice?.title ?? '이 공고';

  return (
    <View style={[styles.container, { paddingTop: insets.top }]}>
      {/* 상단 「수정」(입력 내용 수정 B12·B13)은 별도 티켓에서 붙인다. */}
      <TopBar
        title={isClosedRecord ? '과거 신청 상세' : '신청 상세'}
        onBackPress={() => router.back()}
      />
      <ScrollView
        contentContainerStyle={[
          styles.scrollContent,
          { paddingBottom: insets.bottom + spacing[24] },
        ]}
      >
        {content}
      </ScrollView>
      {noticeEvidence.sheet}
      {isDeleteDialogOpen && (
        <DeleteConfirmDialog
          title="앱에서 기록을 삭제할까요?"
          description="앱 기록만 지워져요. 기관에 낸 신청이나 결과는 바뀌지 않아요."
          note="마지막 기록이면 빈 목록이 보여요. '신청한 적 없음'으로 바뀌지 않아요."
          onCancel={() => setIsDeleteDialogOpen(false)}
          onConfirm={() => {
            setIsDeleteDialogOpen(false);
            deletion.deleteRecord();
          }}
        />
      )}
      {toastMessage !== null && (
        <Toast
          message={toastMessage}
          bottomOffset={insets.bottom + spacing[24]}
          onHide={hideToast}
        />
      )}
      {isCelebrating && (
        <ContractCelebrationSheet
          noticeTitle={noticeTitle}
          onConfirm={() => {
            setIsCelebrating(false);
            goToClosedTab();
          }}
        />
      )}
    </View>
  );
}

interface RetryLineProps {
  message: string;
  onRetry: () => void;
}

/** 한 칸만 못 불러왔을 때 그 자리에 두는 「다시 시도」 줄(명세 「신청 관리 호출 구성」). */
function RetryLine({ message, onRetry }: RetryLineProps) {
  return (
    <View style={styles.retryLine}>
      <Text style={styles.retryMessage}>{message}</Text>
      <Pressable accessibilityRole="button" hitSlop={spacing[8]} onPress={onRetry}>
        <Text style={styles.retryLabel}>다시 시도</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.surface,
  },
  scrollContent: {
    flexGrow: 1,
    paddingHorizontal: spacing[20],
    paddingTop: spacing[16],
  },
  body: {
    gap: spacing[20],
  },
  loading: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingTop: sizes.emptyStateTopInset,
  },
  saveError: {
    ...textStyles.caption12Bold,
    color: colors.statusError,
  },
  retryLine: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[8],
  },
  retryMessage: {
    ...textStyles.caption12Regular,
    flex: 1,
    color: colors.textSecondary,
  },
  retryLabel: {
    ...textStyles.caption12Bold,
    color: colors.textAccent,
  },
});

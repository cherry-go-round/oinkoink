import { router } from 'expo-router';
import { useRef, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ErrorState } from '@/components/ErrorState';
import { TopBar } from '@/components/TopBar';
import { useRefetchOnFocus } from '@/hooks/useRefetchOnFocus';
import { colors } from '@/theme/colors';
import { sizes, spacing } from '@/theme/spacing';
import { textStyles } from '@/theme/typography';

import { ContractCelebrationSheet } from '../components/ContractCelebrationSheet';
import { CurrentStatusCard, type CurrentStatusCardHandle } from '../components/CurrentStatusCard';
import { DetailHeader } from '../components/DetailHeader';
import { NextTaskCard } from '../components/NextTaskCard';
import { useApplicationDetail, useReviewSubmission } from '../hooks/useApplicationDetail';
import { useApplicationStatusEditor } from '../hooks/useHousingApplications';
import { applicationKeys } from '../queryKeys';

interface ApplicationDetailScreenProps {
  applicationId: string;
}

/** 목록 종료 탭으로 돌아간다. 상세 아래 쌓인 화면 대신 탭 화면을 다시 보인다. */
function goToClosedTab() {
  router.navigate({ pathname: '/applications', params: { scope: 'CLOSED' } });
}

/**
 * 신청 상세 07-6(Figma 07 `985:1826` 등). 기록 정보 B3, 공고 정보 A14, 다음 할 일 B17을 따로 부른다.
 * 진행 단계 수정(B4)·제출했어요(B5)·제출 취소(B6) 뒤에는 상세·다음 할 일·목록을 다시 받는다.
 */
export function ApplicationDetailScreen({ applicationId }: ApplicationDetailScreenProps) {
  const insets = useSafeAreaInsets();
  const statusCardRef = useRef<CurrentStatusCardHandle>(null);
  const [isCelebrating, setIsCelebrating] = useState(false);
  const { detailQuery, nextTasksQuery, noticeQuery } = useApplicationDetail(applicationId);
  const editor = useApplicationStatusEditor({
    onContractCompleted: () => setIsCelebrating(true),
    onTerminated: goToClosedTab,
  });
  const submission = useReviewSubmission(applicationId);

  useRefetchOnFocus(applicationKeys.detail(applicationId));

  const detail = detailQuery.data;
  const notice = noticeQuery.data ?? null;
  const isSaving = editor.isSaving || submission.isSaving;
  const hasSaveError = editor.hasSaveError || submission.hasSaveError;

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
          isSaving={isSaving}
          onStatusChange={(status) => editor.changeStatus(applicationId, status)}
          onTerminate={(reason) => editor.terminate(applicationId, reason)}
        />
        {nextTasksQuery.isError && (
          <RetryLine message="다음 할 일을 불러오지 못했어요." onRetry={nextTasksQuery.refetch} />
        )}
        {nextTasksQuery.data && (
          <NextTaskCard
            nextTasks={nextTasksQuery.data}
            isSubmitted={isSubmitted}
            isSaving={isSaving}
            onSubmit={submission.submit}
            onCancelSubmission={submission.cancel}
            onRegisterStatus={() => statusCardRef.current?.openMenu()}
          />
        )}
        {/* TODO(S15P31A303-213): 중복신청 안내(B15)를 붙인다. */}
      </View>
    );
  }

  const noticeTitle = detail?.manualNotice?.name ?? notice?.title ?? '이 공고';

  return (
    <View style={[styles.container, { paddingTop: insets.top }]}>
      {/* 상단 「수정」(입력 내용 수정 B12·B13)은 별도 티켓에서 붙인다. */}
      <TopBar title="신청 상세" onBackPress={() => router.back()} />
      <ScrollView
        contentContainerStyle={[
          styles.scrollContent,
          { paddingBottom: insets.bottom + spacing[24] },
        ]}
      >
        {content}
      </ScrollView>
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

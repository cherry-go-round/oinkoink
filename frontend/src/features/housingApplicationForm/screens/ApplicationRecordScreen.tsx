import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useRef } from 'react';
import {
  ActivityIndicator,
  Animated,
  BackHandler,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ErrorState } from '@/components/ErrorState';
import { Icon } from '@/components/Icon';
import { useReduceMotion } from '@/hooks/useReduceMotion';
import { setIsConsentSheetPending } from '@/features/notification/permission/consentSheetRequest';
import { colors } from '@/theme/colors';
import { fineSpacing, radius, sizes, spacing } from '@/theme/spacing';
import { textStyles } from '@/theme/typography';

import { CurrentStatusStep } from '../components/CurrentStatusStep';
import { ManualConfirmStep, ManualInputStep } from '../components/ManualNoticeSteps';
import { NoticeSearchStep } from '../components/NoticeSearchStep';
import { RecordConfirmStep } from '../components/RecordConfirmStep';
import { RecordItemStep } from '../components/RecordItemStep';
import { getStepProgress, type RecordStep } from '../flow';
import { useApplicationRecordFlow } from '../hooks/useApplicationRecordFlow';
import { useStepSlide } from '../hooks/useStepSlide';

/** 화면 순서. 단계가 바뀔 때 본문이 밀리는 방향을 정한다(② 칸은 단계 안에서 0.1씩) */
const STEP_ORDER: Record<RecordStep, number> = {
  search: 0,
  items: 1,
  manualInput: 1,
  status: 2,
  manualConfirm: 2,
  confirm: 3,
};

function exitFlow() {
  // 주소로 바로 들어온 경우(웹 새로고침 등)에는 돌아갈 화면이 없어 신청 관리로 보낸다.
  if (router.canGoBack()) {
    router.back();
  } else {
    router.replace('/applications');
  }
}

function goToApplications() {
  // 돌아간 신청 관리 탭에서 알림 동의 시트를 띄운다. 이미 보였으면 거기서 거른다(FUT-01).
  setIsConsentSheetPending(true);
  router.replace('/applications');
}

/**
 * 등록을 마친 뒤. 공고를 고정해 들어왔으면(공고 상세 칩·주택 탭) 그 공고 상세로 돌아가 칩이 진행 단계로 바뀐 것을 보인다(-803).
 * 공고를 고르며 들어왔으면 신청 관리로 간다.
 */
function exitAfterRegistered(noticeId: string | null) {
  if (noticeId === null) {
    goToApplications();
    return;
  }
  // 알림 동의 시트는 다음에 신청 관리 탭을 열 때 띄운다(FUT-01).
  setIsConsentSheetPending(true);
  if (router.canGoBack()) {
    router.back();
  } else {
    router.replace({ pathname: '/announcements/[id]', params: { id: noticeId } });
  }
}

/**
 * 신청 기록 등록(07-3). 주소에 `noticeId`가 있으면 공고를 고정하고 ①을 건너뛴다.
 * 값은 「등록하기」 때 한 번에 보내므로 단계를 라우트로 나누지 않고 한 화면 안에서 바꾼다.
 */
export function ApplicationRecordScreen() {
  const { noticeId } = useLocalSearchParams<{ noticeId?: string }>();
  const flow = useApplicationRecordFlow(noticeId ?? null, exitFlow, () =>
    exitAfterRegistered(noticeId ?? null),
  );

  const isReduceMotion = useReduceMotion();
  const itemKey = flow.step === 'items' ? (flow.itemField ?? '') : '';
  const slideStyle = useStepSlide(
    `${flow.step}:${itemKey}`,
    STEP_ORDER[flow.step] + (flow.step === 'items' ? flow.itemFieldIndex / 10 : 0),
    isReduceMotion,
  );

  // Android 뒤로 가기도 이전 단계로 간다. 등록 시 최신 goBack을 부르도록 ref로 둔다.
  const goBackRef = useRef(flow.goBack);
  useEffect(() => {
    goBackRef.current = flow.goBack;
  });
  useEffect(() => {
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      goBackRef.current();
      return true;
    });
    return () => subscription.remove();
  }, []);

  function getTitle(): string {
    if (flow.step === 'manualInput') {
      return '1/2';
    }
    if (flow.step === 'manualConfirm') {
      return '2/2';
    }
    const { current, total } = getStepProgress(flow.step, flow.isNoticeFixed, flow.isItemsSkipped);
    return `${current}/${total}`;
  }

  function renderStep() {
    if (flow.step === 'search') {
      return (
        <NoticeSearchStep
          input={flow.searchInput}
          onInputChange={flow.setSearchInput}
          keyword={flow.searchKeyword}
          onKeywordChange={flow.setSearchKeyword}
          pickedNotice={flow.pickedNotice}
          onNoticePick={flow.pickNotice}
          onManualPress={() => flow.setStep('manualInput')}
          onNextPress={() => flow.setStep('items')}
        />
      );
    }
    if (flow.step === 'manualInput') {
      return (
        <ManualInputStep
          input={flow.manualInput}
          onInputChange={flow.setManualInput}
          onNextPress={() => flow.setStep('manualConfirm')}
        />
      );
    }
    if (flow.step === 'manualConfirm') {
      return flow.manualInput.statusChoice ? (
        <ManualConfirmStep
          input={flow.manualInput}
          statusChoice={flow.manualInput.statusChoice}
          isRegistering={flow.manualMutation.isPending}
          isRegisterFailed={flow.manualMutation.isError}
          onRegisterPress={flow.registerManualRecord}
        />
      ) : null;
    }
    if (flow.formQuery.isError) {
      return <ErrorState error={flow.formQuery.error} onRetryPress={flow.formQuery.refetch} />;
    }
    if (!flow.form || !flow.answers) {
      return <ActivityIndicator color={colors.textAccent} style={styles.loading} />;
    }
    if (flow.step === 'items' && flow.itemField) {
      return (
        <RecordItemStep
          form={flow.form}
          answers={flow.answers}
          field={flow.itemField}
          isFirstField={flow.itemFieldIndex === 0}
          onAnswerChange={flow.changeAnswer}
          onAnswerAndNext={flow.answerAndGoNext}
          onNextPress={() => flow.goToNextItem()}
        />
      );
    }
    if (flow.step === 'status') {
      return (
        <CurrentStatusStep
          statusFlow={flow.form.statusFlow}
          statusChoice={flow.statusChoice}
          onStatusChoiceChange={flow.setStatusChoice}
          onNextPress={() => flow.setStep('confirm')}
        />
      );
    }
    return flow.statusChoice ? (
      <RecordConfirmStep
        form={flow.form}
        answers={flow.answers}
        statusChoice={flow.statusChoice}
        hasActiveRecord={flow.hasActiveRecord}
        duplicateRecords={flow.duplicateRecords}
        isDuplicateAccepted={flow.isDuplicateAccepted}
        onDuplicateAccept={() => flow.setIsDuplicateAccepted(true)}
        onExistingRecordPress={goToApplications}
        isRegistering={flow.linkedMutation.isPending}
        isRegisterFailed={flow.linkedMutation.isError}
        onRegisterPress={flow.registerLinkedRecord}
      />
    ) : null;
  }

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <View style={styles.topBar}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="뒤로 가기"
          onPress={flow.goBack}
          style={styles.backButton}
        >
          <Icon name="chevron-left" size={sizes.closeIcon} color={colors.textPrimary} />
        </Pressable>
        <Text
          style={styles.topBarTitle}
          numberOfLines={1}
          accessibilityLabel={`신청 기록 ${getTitle()} 단계`}
        >
          {getTitle()}
        </Text>
        <View style={styles.backButton} />
      </View>
      <KeyboardAvoidingView
        style={styles.body}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <Animated.View style={[styles.body, slideStyle]}>{renderStep()}</Animated.View>
      </KeyboardAvoidingView>
    </SafeAreaView>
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
  backButton: {
    alignItems: 'center',
    justifyContent: 'center',
    width: sizes.iconButton,
    height: sizes.iconButton,
    borderRadius: radius.full,
    padding: fineSpacing[6],
  },
  // 단계 숫자만 크게(Figma 08 「공고 상세에서 진입 · 확정」, -842)
  topBarTitle: {
    ...textStyles.body16Bold,
    flex: 1,
    color: colors.textPrimary,
    textAlign: 'center',
  },
  body: {
    flex: 1,
  },
  loading: {
    flex: 1,
  },
});

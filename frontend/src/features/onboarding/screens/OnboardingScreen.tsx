import { Image } from 'expo-image';
import { type ReactNode, useState } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button } from '@/components/Button';
import { useAuth } from '@/features/auth/hooks/useAuth';
import { colors } from '@/theme/colors';
import { fineSpacing, radius, sizes, spacing } from '@/theme/spacing';
import { textStyles } from '@/theme/typography';

import { completeOnboarding } from '../api';
import { HouseholdScopeGuide } from '../components/HouseholdScopeGuide';
import { InfoCard } from '../components/InfoCard';
import { OnboardingProgress } from '../components/OnboardingProgress';
import { getInitialValue, QuestionInput, type ValidValue } from '../components/QuestionInput';
import { ReviewSummary } from '../components/ReviewSummary';
import { getTodayDateKey } from '../dates';
import { useOnboardingAnswers } from '../hooks/useOnboardingAnswers';
import { getQuestion, type Question, STEP_COUNT, STEP_LABELS } from '../questions';
import { listSummarySections } from '../summary';
import type { Answer, OnboardingAnswers, OnboardingValues, QuestionId } from '../types';

// Figma 본문 위 여백(26px)·아래 여백(18px)과 하단 버튼 영역 여백(위 18px·아래 38px). 4/8 그리드 밖 값이다.
const CONTENT_TOP_PADDING = 26;
const CONTENT_BOTTOM_PADDING = 18;
const CTA_TOP_PADDING = 18;
const CTA_BOTTOM_PADDING = 38;

/**
 * 온보딩(Figma v3 `ON 1-1`~`ON 9`). 질문을 하나씩 보여 주고 답에 따라 다음 질문을 고른다.
 * 마지막 질문 다음에는 최종 확인을 열고, '확인했어요'를 누르면 Home으로 간다.
 */
export function OnboardingScreen() {
  const { finishOnboarding } = useAuth();
  const onboarding = useOnboardingAnswers();
  const [today] = useState(() => getTodayDateKey());
  const [isCompleting, setIsCompleting] = useState(false);

  async function handleConfirmPress() {
    setIsCompleting(true);
    try {
      await completeOnboarding();
      finishOnboarding();
    } finally {
      setIsCompleting(false);
    }
  }

  if (!onboarding.isLoaded) {
    return null;
  }

  if (onboarding.currentScreenId === 'review') {
    return (
      <OnboardingFrame
        stepLabel={`${STEP_COUNT} / ${STEP_COUNT} · 최종 확인`}
        step={STEP_COUNT}
        title={'입력한 내용을\n확인해 주세요'}
        description="영역마다 수정할 수 있어요."
        canGoBack={onboarding.canGoBack}
        onBackPress={onboarding.goBack}
        footer={
          <Button label="확인했어요" isDisabled={isCompleting} onPress={handleConfirmPress} />
        }
      >
        <ReviewSummary
          sections={listSummarySections(onboarding.answers, today)}
          onEditPress={onboarding.editStep}
        />
      </OnboardingFrame>
    );
  }

  return (
    <QuestionScreen
      key={onboarding.currentScreenId}
      question={getQuestion(onboarding.currentScreenId)}
      answers={onboarding.answers}
      today={today}
      canGoBack={onboarding.canGoBack}
      onBackPress={onboarding.goBack}
      onSubmit={onboarding.submitAnswer}
    />
  );
}

interface QuestionScreenProps {
  question: Question;
  answers: OnboardingAnswers;
  today: string;
  canGoBack: boolean;
  onBackPress: () => void;
  onSubmit: <K extends QuestionId>(id: K, answer: Answer<OnboardingValues[K]>) => void;
}

/** 질문 한 화면. 질문이 바뀌면 key가 바뀌어 입력 상태를 새로 만든다. */
function QuestionScreen({
  question,
  answers,
  today,
  canGoBack,
  onBackPress,
  onSubmit,
}: QuestionScreenProps) {
  const [value, setValue] = useState<ValidValue>(() => getInitialValue(question, answers));

  function handleNextPress() {
    if (value !== null) {
      onSubmit(question.id, { status: 'answered', value } as Answer<OnboardingValues[QuestionId]>);
    }
  }

  return (
    <OnboardingFrame
      stepLabel={`${question.step} / ${STEP_COUNT} · ${STEP_LABELS[question.step]}`}
      step={question.step}
      title={question.title}
      description={question.description}
      canGoBack={canGoBack}
      onBackPress={onBackPress}
      footer={
        <>
          <Button label="다음" isDisabled={value === null} onPress={handleNextPress} />
          {question.canSkip && (
            <Pressable
              accessibilityRole="button"
              hitSlop={spacing[8]}
              onPress={() => onSubmit(question.id, { status: 'unknown' })}
            >
              <Text style={styles.skipLink}>잘 모르겠어요, 넘어갈게요</Text>
            </Pressable>
          )}
        </>
      }
    >
      <QuestionInput question={question} answers={answers} today={today} onValueChange={setValue} />
      {question.info && <InfoCard title={question.info.title} body={question.info.body} />}
      {question.guide === 'householdScope' && <HouseholdScopeGuide />}
    </OnboardingFrame>
  );
}

interface OnboardingFrameProps {
  stepLabel: string;
  step: number;
  title: string;
  description: string;
  canGoBack: boolean;
  onBackPress: () => void;
  /** 하단 고정 버튼 영역 */
  footer: ReactNode;
  children: ReactNode;
}

/** 온보딩 화면 틀(Figma Top App Bar + 진행 막대 + 본문 + Bottom CTA). 질문과 최종 확인이 함께 쓴다. */
function OnboardingFrame({
  stepLabel,
  step,
  title,
  description,
  canGoBack,
  onBackPress,
  footer,
  children,
}: OnboardingFrameProps) {
  const insets = useSafeAreaInsets();

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <View style={styles.topBar}>
        {canGoBack ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="이전 질문"
            onPress={onBackPress}
            style={styles.backButton}
          >
            <Image source={require('@/assets/icons/back.svg')} style={styles.backIcon} />
          </Pressable>
        ) : (
          <View style={styles.backButton} />
        )}
        <Text style={styles.stepLabel}>{stepLabel}</Text>
        <View style={styles.backButton} />
      </View>
      <View style={styles.progress}>
        <OnboardingProgress step={step} stepCount={STEP_COUNT} />
      </View>

      <KeyboardAvoidingView
        style={styles.body}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          <Text style={styles.title}>{title}</Text>
          <Text style={styles.description}>{description}</Text>
          {children}
        </ScrollView>

        <View
          style={[
            styles.cta,
            { paddingBottom: Math.max(CTA_BOTTOM_PADDING, insets.bottom + spacing[16]) },
          ]}
        >
          {footer}
        </View>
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
    justifyContent: 'space-between',
    height: sizes.topAppBarHeight,
    paddingHorizontal: spacing[12],
  },
  backButton: {
    alignItems: 'center',
    justifyContent: 'center',
    width: sizes.iconButton,
    height: sizes.iconButton,
    borderRadius: radius.full,
  },
  backIcon: {
    width: sizes.iconLarge,
    height: sizes.iconLarge,
  },
  stepLabel: {
    ...textStyles.label13Medium,
    color: colors.textSecondary,
  },
  progress: {
    paddingTop: spacing[4],
    paddingBottom: spacing[12],
    paddingHorizontal: spacing[20],
  },
  body: {
    flex: 1,
  },
  content: {
    gap: spacing[12],
    paddingTop: CONTENT_TOP_PADDING,
    paddingBottom: CONTENT_BOTTOM_PADDING,
    paddingHorizontal: spacing[20],
  },
  title: {
    ...textStyles.title22Bold,
    color: colors.textPrimary,
  },
  description: {
    ...textStyles.body14Regular,
    color: colors.textSecondary,
  },
  cta: {
    alignItems: 'center',
    gap: fineSpacing[14],
    paddingTop: CTA_TOP_PADDING,
    paddingHorizontal: spacing[20],
    backgroundColor: colors.surface,
  },
  skipLink: {
    ...textStyles.body14Regular,
    color: colors.textSecondary,
    textDecorationLine: 'underline',
  },
});

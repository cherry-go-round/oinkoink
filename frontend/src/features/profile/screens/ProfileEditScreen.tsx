import { useMutation, useQueryClient } from '@tanstack/react-query';
import { type Href, router } from 'expo-router';
import { useRef, useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  type LayoutChangeEvent,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button } from '@/components/Button';
import { ErrorState } from '@/components/ErrorState';
import { ChoiceChips } from '@/features/additionalQuestions/components/ChoiceChips';
import { CheckLine } from '@/features/onboarding/components/Checkbox';
import { QuestionInput, type ValidValue } from '@/features/onboarding/components/QuestionInput';
import { getTodayDateKey } from '@/features/onboarding/dates';
import { isQuestionVisible, normalizeAnswers, updateAnswer } from '@/features/onboarding/flow';
import { buildStepRequest, toOnboardingAnswers } from '@/features/onboarding/profileMapping';
import type { ProfileItem } from '@/features/onboarding/profileMapping';
import { type Question, QUESTIONS, STEP_LABELS } from '@/features/onboarding/questions';
import { getSaveErrorMessage } from '@/features/onboarding/saveErrors';
import type { Answer, OnboardingValues, QuestionId } from '@/features/onboarding/types';
import { colors } from '@/theme/colors';
import { spacing } from '@/theme/spacing';
import { textStyles } from '@/theme/typography';

import {
  buildConditionContext,
  type ConditionContext,
  getChecklistId,
  getFieldItem,
  isChecklistGroup,
  isFieldVisible,
  listChecklistItemIds,
  listGroupFieldIds,
  listStepGroupCodes,
  updateChecklist,
} from '../additionalAnswers';
import { ADDITIONAL_FIELDS, ADDITIONAL_GROUPS } from '../additionalFields';
import { saveProfileSection } from '../api';
import { AdditionalFieldInput } from '../components/AdditionalFieldInput';
import { ChecklistInput } from '../components/ChecklistInput';
import { ProfileSaveConfirmSheet } from '../components/ProfileSaveConfirmSheet';
import { ProfileTopBar } from '../components/ProfileTopBar';
import { MY_PROFILE_QUERY_KEY, useMyProfile } from '../hooks/useMyProfile';
import { invalidateAssessmentQueries } from '../invalidateAssessmentQueries';
import { buildAdditionalAnswerInputs } from '../profileDraft';
import { listProfileChanges, toAdditionalAnswers } from '../profileRows';
import type { AdditionalAnswers, MyProfile, ProfileChange } from '../types';

// Figma 하단 버튼 영역 아래 여백(38px). 4/8 그리드 밖 값이다.
const CTA_BOTTOM_PADDING = 38;

// 예/아니요 질문의 작은 버튼(추가 질문 시트의 자녀별 예/아니요와 같은 모양)
const YES_NO_OPTIONS = [
  { value: true, label: '네' },
  { value: false, label: '아니요' },
];

function getAnsweredBoolean(answers: EditAnswers, id: QuestionId): boolean | null {
  const answer = answers[id];
  return answer?.status === 'answered' && typeof answer.value === 'boolean' ? answer.value : null;
}

function goBackToProfileInfo() {
  if (router.canGoBack()) {
    router.back();
  } else {
    router.replace('/my-info' as Href);
  }
}

interface ProfileEditScreenProps {
  step: number;
  /** 열자마자 내려가 보여 줄 칸 id(조회·검색의 「입력하기」) */
  focusId?: string;
}

/**
 * 영역 수정(USR-02). 온보딩 질문과 그 영역의 추가 질문을 한 화면에서 고친다.
 * 추가 질문은 답하지 않은 것도 모두 나오고, 대상 묶음은 체크 목록으로 받는다.
 */
export function ProfileEditScreen({ step, focusId }: ProfileEditScreenProps) {
  const profileRequest = useMyProfile();

  if (profileRequest.error) {
    return (
      <SafeAreaView style={styles.container} edges={['top']}>
        <ProfileTopBar title={`${STEP_LABELS[step]} 수정`} onBackPress={goBackToProfileInfo} />
        <ErrorState error={profileRequest.error} onRetryPress={profileRequest.refetch} />
      </SafeAreaView>
    );
  }
  if (!profileRequest.data) {
    return (
      <SafeAreaView style={styles.container} edges={['top']}>
        <ProfileTopBar title={`${STEP_LABELS[step]} 수정`} onBackPress={goBackToProfileInfo} />
        <View style={styles.loading}>
          <ActivityIndicator color={colors.textAccent} />
        </View>
      </SafeAreaView>
    );
  }
  return <EditForm step={step} focusId={focusId} profile={profileRequest.data} />;
}

function EditForm({ step, focusId, profile }: ProfileEditScreenProps & { profile: MyProfile }) {
  const insets = useSafeAreaInsets();
  const queryClient = useQueryClient();
  const [today] = useState(() => getTodayDateKey());
  const [original] = useState(() => ({
    answers: toOnboardingAnswers(profile),
    additionalAnswers: toAdditionalAnswers(profile),
  }));
  const [answers, setAnswers] = useState(original.answers);
  const [additionalAnswers, setAdditionalAnswers] = useState(original.additionalAnswers);
  // 덜 입력한 칸. 이 칸이 있으면 저장하지 않는다.
  const [invalidIds, setInvalidIds] = useState<ReadonlySet<string>>(new Set());
  const [isConfirmOpen, setIsConfirmOpen] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const scrollRef = useRef<ScrollView>(null);
  const hasScrolledToFocusRef = useRef(false);

  const questions = QUESTIONS.filter(
    (question) => question.step === step && isQuestionVisible(question, answers),
  );
  const context = buildConditionContext(answers, additionalAnswers);
  const changes = listProfileChanges(step, original, { answers, additionalAnswers }, today);
  const questionIds = new Set<string>(questions.map((question) => question.id));
  const hasInvalid = [...invalidIds].some(
    (id) => questionIds.has(id) || isFieldVisible(id, additionalAnswers, context),
  );

  const saveMutation = useMutation({
    mutationFn: () =>
      saveProfileSection(step, {
        ...buildStepRequest(step, answers),
        additionalAnswers: buildAdditionalAnswerInputs(
          original.additionalAnswers,
          additionalAnswers,
          context,
        ),
      }),
    onSuccess: async () => {
      // 판정 결과는 BE가 다음 조회 때 새 입력으로 다시 낸다. 기다리지 않고 닫는다(-556).
      invalidateAssessmentQueries(queryClient);
      await queryClient.invalidateQueries({ queryKey: MY_PROFILE_QUERY_KEY });
      goBackToProfileInfo();
    },
    onError: (error) => {
      setIsConfirmOpen(false);
      setSaveError(getSaveErrorMessage(error));
    },
  });

  function markInvalid(id: string, isInvalid: boolean) {
    setInvalidIds((previous) => {
      const next = new Set(previous);
      if (isInvalid) {
        next.add(id);
      } else {
        next.delete(id);
      }
      return next;
    });
  }

  function handleQuestionValueChange(question: Question, value: ValidValue) {
    markInvalid(question.id, value === null);
    if (value !== null) {
      setAnswers((previous) =>
        updateAnswer(previous, question.id, {
          status: 'answered',
          value,
        } as Answer<OnboardingValues[QuestionId]>),
      );
    }
  }

  function handleQuestionUnknownPress(question: Question) {
    markInvalid(question.id, false);
    setAnswers((previous) => {
      if (previous[question.id]?.status !== 'unknown') {
        return updateAnswer(previous, question.id, { status: 'unknown' });
      }
      // 체크를 풀면 처음 값으로 돌린다. 처음부터 모름이었으면 칸이 비어 미입력이 된다.
      const next = { ...previous };
      delete next[question.id];
      const before = original.answers[question.id];
      return before?.status === 'answered'
        ? updateAnswer(next, question.id, before as Answer<OnboardingValues[QuestionId]>)
        : normalizeAnswers(next);
    });
  }

  function handleAdditionalChange(key: string, item: ProfileItem | null) {
    markInvalid(key, item === null);
    setAdditionalAnswers((previous: AdditionalAnswers) => {
      if (item !== null) {
        return { ...previous, [key]: item };
      }
      // 모름을 풀거나 칸을 비우면 입력을 기다린다. 저장되는 값은 다음 입력에서 정해진다.
      return { ...previous, [key]: { key, state: 'NOT_ANSWERED', value: null } };
    });
  }

  function handleChecklistPress(itemIds: string[], itemId: string | null) {
    setAdditionalAnswers((previous) => updateChecklist(previous, itemIds, itemId));
  }

  // 「입력하기」로 들어오면 그 칸이 처음 그려졌을 때 한 번 내려간다.
  function handleBlockLayout(ids: string[], event: LayoutChangeEvent) {
    if (focusId === undefined || hasScrolledToFocusRef.current || !ids.includes(focusId)) {
      return;
    }
    hasScrolledToFocusRef.current = true;
    const { y } = event.nativeEvent.layout;
    requestAnimationFrame(() => {
      scrollRef.current?.scrollTo({ y: Math.max(0, y - spacing[16]), animated: true });
    });
  }

  function handleSavePress() {
    setSaveError(null);
    if (changes.length === 0) {
      goBackToProfileInfo();
    } else {
      setIsConfirmOpen(true);
    }
  }

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <ProfileTopBar title={`${STEP_LABELS[step]} 수정`} onBackPress={goBackToProfileInfo} />
      <KeyboardAvoidingView
        style={styles.body}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView
          ref={scrollRef}
          contentContainerStyle={styles.content}
          keyboardShouldPersistTaps="handled"
        >
          <Text style={styles.title}>{STEP_LABELS[step]}</Text>
          <Text style={styles.description}>바꾼 값은 공고 결과를 다시 볼 때 반영돼요.</Text>
          {questions.map((question) => (
            <QuestionBlock
              key={getQuestionBlockKey(question, answers)}
              onLayout={(event) => handleBlockLayout([question.id], event)}
              question={question}
              answers={answers}
              today={today}
              changes={changes}
              onValueChange={(value) => handleQuestionValueChange(question, value)}
              onUnknownPress={() => handleQuestionUnknownPress(question)}
            />
          ))}
          {listStepGroupCodes(step).map((code) => (
            <AdditionalGroup
              key={code}
              code={code}
              additionalAnswers={additionalAnswers}
              context={context}
              today={today}
              changes={changes}
              onFieldChange={handleAdditionalChange}
              onChecklistPress={handleChecklistPress}
              onBlockLayout={handleBlockLayout}
            />
          ))}
        </ScrollView>
        <View
          style={[
            styles.cta,
            { paddingBottom: Math.max(CTA_BOTTOM_PADDING, insets.bottom + spacing[16]) },
          ]}
        >
          {saveError !== null ? (
            <Text accessibilityRole="alert" style={styles.saveError}>
              {saveError}
            </Text>
          ) : null}
          <Button
            label="저장"
            isDisabled={hasInvalid || saveMutation.isPending}
            onPress={handleSavePress}
          />
        </View>
      </KeyboardAvoidingView>
      {isConfirmOpen ? (
        <ProfileSaveConfirmSheet
          changes={changes}
          isSaving={saveMutation.isPending}
          onCancel={() => setIsConfirmOpen(false)}
          onConfirm={() => saveMutation.mutate()}
        />
      ) : null}
    </SafeAreaView>
  );
}

/** 모름을 풀거나 관계가 바뀌면 입력 칸을 새로 만든다. 입력 부품이 처음 값만 읽기 때문이다. */
function getQuestionBlockKey(question: Question, answers: EditAnswers): string {
  const status = answers[question.id]?.status === 'unknown' ? 'unknown' : 'input';
  const relations =
    question.input === 'counts' && answers.householdRelations?.status === 'answered'
      ? answers.householdRelations.value.join()
      : '';
  return `${question.id}/${status}/${relations}`;
}

type EditAnswers = ReturnType<typeof toOnboardingAnswers>;

interface QuestionBlockProps {
  question: Question;
  answers: EditAnswers;
  today: string;
  changes: ProfileChange[];
  onValueChange: (value: ValidValue) => void;
  onUnknownPress: () => void;
  onLayout: (event: LayoutChangeEvent) => void;
}

function QuestionBlock({
  question,
  answers,
  today,
  changes,
  onValueChange,
  onUnknownPress,
  onLayout,
}: QuestionBlockProps) {
  const isUnknown = answers[question.id]?.status === 'unknown';

  return (
    <View style={styles.block} onLayout={onLayout}>
      <Text style={styles.questionTitle}>{question.title.replace('\n', ' ')}</Text>
      {isUnknown ? null : question.input === 'yesNo' ? (
        // 온보딩의 돼지 카드는 한 질문씩 크게 물을 때 쓰고, 여러 질문을 모아 고치는 여기서는 작은 버튼을 쓴다.
        <ChoiceChips
          options={YES_NO_OPTIONS}
          value={getAnsweredBoolean(answers, question.id)}
          onChange={onValueChange}
        />
      ) : (
        <QuestionInput
          question={question}
          answers={answers}
          today={today}
          onValueChange={onValueChange}
        />
      )}
      {question.canSkip ? (
        <CheckLine label="잘 모르겠어요" isChecked={isUnknown} onPress={onUnknownPress} />
      ) : null}
      <PreviousValue id={question.id} changes={changes} />
    </View>
  );
}

interface AdditionalGroupProps {
  code: string;
  additionalAnswers: AdditionalAnswers;
  context: ConditionContext;
  today: string;
  changes: ProfileChange[];
  onFieldChange: (id: string, item: ProfileItem | null) => void;
  onChecklistPress: (itemIds: string[], itemId: string | null) => void;
  onBlockLayout: (ids: string[], event: LayoutChangeEvent) => void;
}

/** 추가 질문 묶음 하나. 대상 묶음은 체크 목록 뒤에 예/아니오가 아닌 칸과 고른 항목의 세부 칸을 잇는다. */
function AdditionalGroup({
  code,
  additionalAnswers,
  context,
  today,
  changes,
  onFieldChange,
  onChecklistPress,
  onBlockLayout,
}: AdditionalGroupProps) {
  const visibleIds = listGroupFieldIds(code).filter((id) =>
    isFieldVisible(id, additionalAnswers, context),
  );
  if (visibleIds.length === 0) {
    return null;
  }
  const title = ADDITIONAL_GROUPS.find((group) => group.code === code)?.title ?? '';
  const itemIds = isChecklistGroup(code)
    ? listChecklistItemIds(code, additionalAnswers, context)
    : [];
  const fieldIds = visibleIds.filter((id) => !itemIds.includes(id));

  function renderField(id: string) {
    return (
      <View key={id} style={styles.block}>
        <AdditionalFieldInput
          fieldKey={id}
          field={ADDITIONAL_FIELDS[id]}
          item={getFieldItem(id, additionalAnswers)}
          today={today}
          onChange={(item) => onFieldChange(id, item)}
        />
        <PreviousValue id={id} changes={changes} />
      </View>
    );
  }

  // 「입력하기」로 들어온 칸이 이 묶음에 있으면 묶음 맨 위로 내려간다. 안쪽 칸의 위치는 묶음 기준이라 쓰지 않는다.
  function handleGroupLayout(event: LayoutChangeEvent) {
    onBlockLayout([getChecklistId(code), ...visibleIds], event);
  }

  if (itemIds.length === 0) {
    return (
      <View style={styles.group} onLayout={handleGroupLayout}>
        <Text style={styles.groupTitle}>{title}</Text>
        {fieldIds.map(renderField)}
      </View>
    );
  }
  const items = itemIds.map((id) => {
    const item = getFieldItem(id, additionalAnswers);
    return {
      id,
      label: ADDITIONAL_FIELDS[id].label,
      isChecked: item?.state === 'ANSWERED' && item.value === true,
      isAnsweredNo: item?.state === 'ANSWERED' && item.value === false,
    };
  });
  const checklistId = getChecklistId(code);
  return (
    <View style={styles.group} onLayout={handleGroupLayout}>
      <View style={styles.block}>
        <ChecklistInput
          title={title}
          items={items}
          isNoneChecked={items.every((item) => item.isAnsweredNo)}
          onPress={(itemId) => onChecklistPress(itemIds, itemId)}
        />
        <PreviousValue id={checklistId} changes={changes} />
      </View>
      {fieldIds.map(renderField)}
    </View>
  );
}

function PreviousValue({ id, changes }: { id: string; changes: ProfileChange[] }) {
  const change = changes.find((item) => item.id === id);
  return change ? <Text style={styles.previous}>{`이전 값 ${change.before}`}</Text> : null;
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.surface,
  },
  loading: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  body: {
    flex: 1,
  },
  content: {
    gap: spacing[20],
    paddingTop: spacing[20],
    paddingBottom: spacing[20],
    paddingHorizontal: spacing[20],
  },
  title: {
    ...textStyles.title22Bold,
    color: colors.textPrimary,
  },
  description: {
    ...textStyles.body14Regular,
    marginTop: -spacing[12],
    color: colors.textSecondary,
  },
  block: {
    gap: spacing[8],
  },
  questionTitle: {
    ...textStyles.body14Bold,
    color: colors.textPrimary,
  },
  group: {
    gap: spacing[12],
  },
  groupTitle: {
    ...textStyles.body14Bold,
    color: colors.textSecondary,
  },
  previous: {
    ...textStyles.caption12Medium,
    color: colors.textAccent,
  },
  cta: {
    gap: spacing[12],
    paddingTop: spacing[16],
    paddingHorizontal: spacing[20],
    backgroundColor: colors.surface,
  },
  saveError: {
    ...textStyles.body14Regular,
    color: colors.statusError,
    textAlign: 'center',
  },
});

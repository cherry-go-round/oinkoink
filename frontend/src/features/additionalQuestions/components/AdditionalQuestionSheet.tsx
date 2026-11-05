import { useState } from 'react';
import { KeyboardAvoidingView, Modal, Platform, Pressable, StyleSheet, View } from 'react-native';

import { getTodayDateKey } from '@/features/onboarding/dates';
import type { ChildEntry } from '@/features/onboarding/types';
import { colors } from '@/theme/colors';
import { radius } from '@/theme/spacing';

import { addChild } from '../api';
import {
  buildQuestionAnswers,
  createQuestionDraft,
  isDraftReady,
  type QuestionDraft,
} from '../answers';
import { getCurrentQuestion } from '../flow';
import type { useQuestionSheet } from '../hooks/useQuestionSheet';
import { getSheetEyebrow, SAVE_FAILED_MESSAGE } from '../labels';
import type { AdditionalQuestion, AnswerValue } from '../types';
import { HouseholdMemberQuestion } from './HouseholdMemberQuestion';
import { PeriodQuestion } from './PeriodQuestion';
import { QuestionFields } from './QuestionFields';
import { QuestionSheetLayout } from './QuestionSheetLayout';

type QuestionSheetState = ReturnType<typeof useQuestionSheet>;

interface AdditionalQuestionSheetProps {
  sheet: QuestionSheetState;
}

/**
 * 추가 질문 바텀시트(Figma 섹션 `1133:3611`). 다음 질문으로 넘어가면 같은 시트에서 내용만 바뀐다.
 * 질문마다 `key`를 달아 입력값을 새로 시작하고, 저장에 실패하면 입력값을 그대로 둔다.
 */
export function AdditionalQuestionSheet({ sheet }: AdditionalQuestionSheetProps) {
  const { queue, isSaving, closeSheet } = sheet;

  if (!queue) {
    return null;
  }

  const question = getCurrentQuestion(queue);
  const eyebrow = getSheetEyebrow(question, queue.position, queue.questions.length);

  function handleDismiss() {
    if (!isSaving) {
      closeSheet();
    }
  }

  return (
    <Modal transparent animationType="fade" statusBarTranslucent onRequestClose={handleDismiss}>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={styles.keyboardArea}
      >
        <Pressable accessibilityLabel="닫기" style={styles.overlay} onPress={handleDismiss} />
        <View style={styles.sheet}>
          <QuestionContent
            key={question.questionId}
            question={question}
            eyebrow={eyebrow}
            sheet={sheet}
          />
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

interface QuestionContentProps {
  question: AdditionalQuestion;
  eyebrow: string;
  sheet: QuestionSheetState;
}

function QuestionContent({ question, eyebrow, sheet }: QuestionContentProps) {
  const { list } = question;

  if (list?.kind === 'HOUSEHOLD_MEMBER') {
    return (
      <HouseholdMemberQuestion
        question={question}
        initialMembers={list.items}
        eyebrow={eyebrow}
        onMembersChange={sheet.markChanged}
        onComplete={sheet.completeList}
        onClose={sheet.closeSheet}
      />
    );
  }
  if (list?.kind === 'PERIOD') {
    return (
      <PeriodQuestion
        question={question}
        list={list}
        eyebrow={eyebrow}
        errorMessage={sheet.saveErrorMessage}
        isSaving={sheet.isSaving}
        onSubmit={sheet.submitAnswers}
        onClose={sheet.closeSheet}
      />
    );
  }
  return <FieldsQuestion question={question} eyebrow={eyebrow} sheet={sheet} />;
}

function FieldsQuestion({ question, eyebrow, sheet }: QuestionContentProps) {
  const [today] = useState(() => getTodayDateKey());
  const [draft, setDraft] = useState<QuestionDraft>(() => createQuestionDraft(question));
  const [childErrorMessage, setChildErrorMessage] = useState<string | null>(null);

  function handleDraftChange(key: string, value: AnswerValue) {
    setDraft((current) => ({ ...current, [key]: value }));
  }

  async function handleChildAdd(child: Omit<ChildEntry, 'id'>) {
    setChildErrorMessage(null);
    try {
      const { children } = await addChild({
        birthDate: child.date,
        isResidentTogether: child.isSameHousehold,
      });
      sheet.replaceSubjects(children);
    } catch {
      setChildErrorMessage(SAVE_FAILED_MESSAGE);
    }
  }

  return (
    <QuestionSheetLayout
      question={question}
      eyebrow={eyebrow}
      errorMessage={sheet.saveErrorMessage ?? childErrorMessage}
      primaryLabel="저장하기"
      isPrimaryDisabled={!isDraftReady(question, draft)}
      isSaving={sheet.isSaving}
      bottomAction={
        question.allowUnknown
          ? { label: '잘 모르겠어요, 넘어갈게요', onPress: sheet.skipQuestion }
          : null
      }
      onPrimaryPress={() => sheet.submitAnswers(buildQuestionAnswers(question, draft))}
      onClosePress={sheet.closeSheet}
    >
      <QuestionFields
        question={question}
        draft={draft}
        today={today}
        onDraftChange={handleDraftChange}
        onChildAdd={handleChildAdd}
      />
    </QuestionSheetLayout>
  );
}

const styles = StyleSheet.create({
  keyboardArea: {
    flex: 1,
    justifyContent: 'flex-end',
  },
  overlay: {
    ...StyleSheet.absoluteFill,
    backgroundColor: colors.overlay,
  },
  sheet: {
    maxHeight: '85%',
    borderTopLeftRadius: radius[24],
    borderTopRightRadius: radius[24],
    backgroundColor: colors.surface,
  },
});

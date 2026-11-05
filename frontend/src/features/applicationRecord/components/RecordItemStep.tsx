import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { FieldBox, fieldTextStyle } from '@/features/onboarding/components/FieldBox';
import { colors } from '@/theme/colors';
import { fineSpacing, spacing } from '@/theme/spacing';
import { textStyles } from '@/theme/typography';

import {
  canLeaveItemsStep,
  isFieldEnabled,
  isFieldShown,
  listApplicantTypes,
  listPriorityOptions,
  listSupplyClasses,
} from '../flow';
import {
  FIELD_LABELS,
  getAnswerLabel,
  getApplicantOptionLabel,
  getNoticeSubtitle,
  getPriorityOptionLabel,
  getSupplyOptionLabel,
} from '../labels';
import type { ApplicationFormResponse, RecordAnswers, RecordField } from '../types';
import { ChoiceSheet, type SheetChoice } from './ChoiceSheet';
import { NoticeSummaryCard } from './RecordCards';
import { StepLayout } from './StepLayout';

const FIELDS: readonly RecordField[] = ['applicantType', 'supplyClass', 'priorityCategory'];

const UNKNOWN_ANSWER = { answerState: 'UNKNOWN' } as const;

const PRIORITY_SHEET_GUIDE = '신청할 때 고른 순위를 선택해 주세요. 신청 후에는 바꿀 수 없어요.';

interface RecordItemStepProps {
  form: ApplicationFormResponse;
  answers: RecordAnswers;
  onAnswerChange: <F extends RecordField>(field: F, answer: RecordAnswers[F]) => void;
  onNextPress: () => void;
}

/** ② 신청 항목 선택(Figma `1028:2564`). 공고에 필요한 칸만 보인다. */
export function RecordItemStep({
  form,
  answers,
  onAnswerChange,
  onNextPress,
}: RecordItemStepProps) {
  const [openField, setOpenField] = useState<RecordField | null>(null);

  function listChoices(field: RecordField): SheetChoice[] {
    const unknownChoice: SheetChoice = {
      key: 'UNKNOWN',
      label: '기억나지 않아요',
      isSelected: answers[field].answerState === 'UNKNOWN',
      onPress: () => onAnswerChange(field, UNKNOWN_ANSWER),
    };
    return [...listValueChoices(field), unknownChoice];
  }

  function listValueChoices(field: RecordField): SheetChoice[] {
    if (field === 'applicantType') {
      return listApplicantTypes(form).map((value) => ({
        key: value,
        label: getApplicantOptionLabel(value),
        isSelected: isAnswered(answers.applicantType, value),
        onPress: () =>
          onAnswerChange('applicantType', { answerState: 'ANSWERED', value, basis: 'USER' }),
      }));
    }
    if (field === 'supplyClass') {
      return listSupplyClasses(form, answers).map((value) => ({
        key: value,
        label: getSupplyOptionLabel(value),
        isSelected: isAnswered(answers.supplyClass, value),
        onPress: () =>
          onAnswerChange('supplyClass', { answerState: 'ANSWERED', value, basis: 'USER' }),
      }));
    }
    return listPriorityOptions(form, answers).map((option) => ({
      key: option.optionId,
      label: getPriorityOptionLabel(option, form.priorityCategoryOptions),
      isSelected: isAnswered(answers.priorityCategory, option.optionId),
      onPress: () =>
        onAnswerChange('priorityCategory', {
          answerState: 'ANSWERED',
          value: option.optionId,
          basis: 'USER',
        }),
    }));
  }

  return (
    <StepLayout
      title="신청한 항목을 선택해 주세요"
      buttonLabel="다음"
      isButtonDisabled={!canLeaveItemsStep(form, answers)}
      onButtonPress={onNextPress}
    >
      <NoticeSummaryCard title={form.notice.title} subtitle={getNoticeSubtitle(form.notice)} />
      {FIELDS.filter((field) => isFieldShown(form, field)).map((field) => (
        <SelectField
          key={field}
          label={FIELD_LABELS[field]}
          value={
            answers[field].answerState === 'NOT_PROVIDED'
              ? '선택해 주세요'
              : getAnswerLabel(form, answers, field)
          }
          hint={getFieldHint(form, answers, field)}
          isDisabled={!isFieldEnabled(form, answers, field)}
          onPress={() => setOpenField(field)}
        />
      ))}
      {openField ? (
        <ChoiceSheet
          title={FIELD_LABELS[openField]}
          description={openField === 'priorityCategory' ? PRIORITY_SHEET_GUIDE : undefined}
          choices={listChoices(openField)}
          onClose={() => setOpenField(null)}
        />
      ) : null}
    </StepLayout>
  );
}

function isAnswered(answer: RecordAnswers[RecordField], value: string): boolean {
  return answer.answerState === 'ANSWERED' && answer.value === value;
}

function getFieldHint(
  form: ApplicationFormResponse,
  answers: RecordAnswers,
  field: RecordField,
): string | null {
  if (!isFieldEnabled(form, answers, field)) {
    return '앞 항목을 고르면 선택할 수 있어요.';
  }
  const answer = answers[field];
  if (answer.answerState !== 'ANSWERED') {
    return null;
  }
  if (answer.basis === 'AUTO') {
    return '하나뿐이라 자동으로 선택했어요.';
  }
  return answer.basis === 'USER'
    ? null
    : '프로필 기준으로 채웠어요. 신청할 때와 다르면 바꿔 주세요.';
}

interface SelectFieldProps {
  label: string;
  value: string;
  hint: string | null;
  isDisabled: boolean;
  onPress: () => void;
}

function SelectField({ label, value, hint, isDisabled, onPress }: SelectFieldProps) {
  return (
    <View style={styles.field}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${label} 선택`}
        accessibilityState={{ disabled: isDisabled }}
        onPress={isDisabled ? undefined : onPress}
      >
        <FieldBox label={label}>
          <Text style={[styles.value, isDisabled && styles.disabledValue]}>{value}</Text>
          <Text style={styles.arrow}>▾</Text>
        </FieldBox>
      </Pressable>
      {hint ? <Text style={styles.hint}>{hint}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  field: {
    gap: fineSpacing[6],
    marginTop: spacing[4],
  },
  value: {
    ...fieldTextStyle,
    flex: 1,
  },
  disabledValue: {
    color: colors.textMuted,
  },
  arrow: {
    ...textStyles.caption12Regular,
    color: colors.textSecondary,
  },
  hint: {
    ...textStyles.caption12Regular,
    color: colors.textSecondary,
  },
});

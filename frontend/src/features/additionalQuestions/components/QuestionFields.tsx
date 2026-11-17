import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { AmountBoxField } from '@/components/form/AmountBoxField';
import { CountField } from '@/components/form/CountField';
import { DateField } from '@/components/form/DateField';
import { OptionRow } from '@/components/form/OptionRow';
import { RegionPicker } from '@/components/form/RegionPicker';
import { YesNoCards } from '@/components/form/YesNoCards';
import { ChildAddSheet } from '@/features/onboarding/components/ChildAddSheet';
import type { ChildEntry } from '@/features/onboarding/types';
import { colors } from '@/theme/colors';
import { fineSpacing, radius, sizes, spacing } from '@/theme/spacing';
import { textStyles } from '@/theme/typography';
import { formatDotDate } from '@/utils/date';
import { getFullAge, isFutureDate } from '@/utils/dateInput';

import {
  getDateMessage,
  getDraftKey,
  getLatestDate,
  getNumberMaxDigits,
  getNumberMessage,
  getRegionField,
  type QuestionDraft,
} from '../answers';
import type { AdditionalQuestion, AnswerValue, QuestionField, QuestionSubject } from '../types';
import { ChoiceChips } from './ChoiceChips';

const YES_NO_OPTIONS = [
  { value: true, label: '네' },
  { value: false, label: '아니요' },
];

interface QuestionFieldsProps {
  question: AdditionalQuestion;
  draft: QuestionDraft;
  today: string;
  onDraftChange: (key: string, value: AnswerValue) => void;
  /** 자녀별 질문의 `+ 자녀 추가` */
  onChildAdd: (child: Omit<ChildEntry, 'id'>) => void;
}

/** 질문의 입력 칸. 사람이 여럿이면 사람마다 카드로 나눈다(T8 자녀별 확인). */
export function QuestionFields({
  question,
  draft,
  today,
  onDraftChange,
  onChildAdd,
}: QuestionFieldsProps) {
  const [isChildSheetOpen, setIsChildSheetOpen] = useState(false);
  const isCardLayout =
    question.subjects.length > 1 || question.subjects.some((subject) => subject.child !== null);
  // 뒤 질문은 앞 답에 맞는 자녀만 오므로 여기서 자녀를 더하지 않는다.
  const canAddChild = question.target === 'CHILD' && question.flow?.role !== 'DEPENDENT';

  function renderSubjectFields(subject: QuestionSubject) {
    if (question.inputType === 'REGION') {
      const key = getDraftKey(subject.subjectId, getRegionField(question).fieldKey);
      // 시트 안에 관심 지역과 같은 두 칸을 바로 놓는다. 선택칸을 눌러 또 다른 화면을 열지 않는다(-843).
      return (
        <RegionPicker
          value={(draft[key] as string | undefined) ?? null}
          onChange={(code) => onDraftChange(key, code)}
          listHeight={sizes.regionPickerListHeight}
        />
      );
    }
    return question.fields.map((field) => {
      const key = getDraftKey(subject.subjectId, field.fieldKey);
      return (
        <FieldInput
          key={key}
          question={question}
          field={field}
          isCompact={isCardLayout}
          today={today}
          value={draft[key] ?? null}
          onChange={(value) => onDraftChange(key, value)}
        />
      );
    });
  }

  return (
    <View style={styles.container}>
      {question.subjects.map((subject) =>
        isCardLayout ? (
          <View key={subject.subjectId} style={styles.card}>
            <SubjectHeader subject={subject} today={today} />
            {renderSubjectFields(subject)}
          </View>
        ) : (
          <View key={subject.subjectId} style={styles.container}>
            {renderSubjectFields(subject)}
          </View>
        ),
      )}
      {canAddChild ? (
        <Pressable
          accessibilityRole="button"
          onPress={() => setIsChildSheetOpen(true)}
          style={styles.addRow}
        >
          <Text style={styles.addLabel}>+ 자녀 추가</Text>
        </Pressable>
      ) : null}
      {isChildSheetOpen ? (
        <ChildAddSheet
          today={today}
          onAdd={(child) => {
            setIsChildSheetOpen(false);
            onChildAdd(child);
          }}
          onClose={() => setIsChildSheetOpen(false)}
        />
      ) : null}
    </View>
  );
}

function getChildSummary(
  birthDate: string,
  isResidentTogether: boolean | null,
  today: string,
): string {
  if (isFutureDate(birthDate, today)) {
    return '태아';
  }
  const household = isResidentTogether ? '같은 세대' : '다른 세대';
  return `${household} · 만 ${getFullAge(birthDate, today)}세`;
}

function SubjectHeader({ subject, today }: { subject: QuestionSubject; today: string }) {
  const { child } = subject;
  const birthDate = child?.birthDate ?? null;
  return (
    <View style={styles.subjectHeader}>
      <Text style={styles.subjectName}>
        {birthDate ? `${subject.label} · ${formatDotDate(birthDate)}` : subject.label}
      </Text>
      {birthDate ? (
        <Text style={styles.subjectSummary}>
          {getChildSummary(birthDate, child?.isResidentTogether ?? null, today)}
        </Text>
      ) : null}
    </View>
  );
}

interface FieldInputProps {
  question: AdditionalQuestion;
  field: QuestionField;
  isCompact: boolean;
  today: string;
  value: AnswerValue;
  onChange: (value: AnswerValue) => void;
}

function FieldInput({ question, field, isCompact, today, value, onChange }: FieldInputProps) {
  const label = field.label ?? question.label;

  switch (question.inputType) {
    case 'DATE': {
      const text = (value as string | null) ?? '';
      return (
        <DateField
          label={label}
          text={text}
          onChangeText={onChange}
          message={getDateMessage(text, getLatestDate(question, today))}
        />
      );
    }
    case 'NUMBER':
      return (
        <CountField
          label={label}
          unit={field.unit ?? ''}
          maxDigits={getNumberMaxDigits(field.unit)}
          message={getNumberMessage(field.unit, value as number | null)}
          value={value as number | null}
          onChange={onChange}
        />
      );
    case 'AMOUNT':
      return (
        <View style={styles.amount}>
          <AmountBoxField label={label} value={value as number | null} onChange={onChange} />
          {field.quickValues.length > 0 ? (
            <View style={styles.quickValues}>
              {field.quickValues.map((quickValue) => (
                <Pressable
                  key={quickValue.label}
                  accessibilityRole="button"
                  onPress={() => onChange(quickValue.value)}
                  style={styles.quickValue}
                >
                  <Text style={styles.quickValueLabel}>{quickValue.label}</Text>
                </Pressable>
              ))}
            </View>
          ) : null}
        </View>
      );
    case 'YES_NO':
      return isCompact ? (
        <ChoiceChips
          options={YES_NO_OPTIONS}
          value={value as boolean | null}
          onChange={onChange}
          isCompact
        />
      ) : (
        <YesNoCards
          yesLabel="네"
          noLabel="아니요"
          value={value as boolean | null}
          onChange={onChange}
        />
      );
    case 'SINGLE_CHOICE':
      return (
        <View style={styles.options}>
          {field.options.map((option) => (
            <OptionRow
              key={option.code}
              type="radio"
              label={option.label}
              isSelected={value === option.code}
              onPress={() => onChange(option.code)}
            />
          ))}
        </View>
      );
    case 'MULTI_CHOICE':
      return <MultiChoice field={field} value={value as string[] | null} onChange={onChange} />;
    default:
      return null;
  }
}

function MultiChoice({
  field,
  value,
  onChange,
}: {
  field: QuestionField;
  value: string[] | null;
  onChange: (value: string[]) => void;
}) {
  const selected = value ?? [];

  function handleOptionPress(code: string, isExclusive: boolean) {
    if (selected.includes(code)) {
      onChange(selected.filter((item) => item !== code));
      return;
    }
    const exclusiveCodes = field.options
      .filter((option) => option.exclusive)
      .map((option) => option.code);
    onChange(
      isExclusive ? [code] : [...selected.filter((item) => !exclusiveCodes.includes(item)), code],
    );
  }

  return (
    <View style={styles.options}>
      {field.options.map((option) => (
        <OptionRow
          key={option.code}
          type="checkbox"
          label={option.label}
          isSelected={selected.includes(option.code)}
          onPress={() => handleOptionPress(option.code, option.exclusive)}
        />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: spacing[12],
  },
  card: {
    gap: spacing[12],
    padding: spacing[16],
    borderRadius: radius[12],
    backgroundColor: colors.bgSubtle,
  },
  subjectHeader: {
    gap: fineSpacing[2],
  },
  subjectName: {
    ...textStyles.body16Bold,
    color: colors.textPrimary,
  },
  subjectSummary: {
    ...textStyles.caption12Regular,
    color: colors.textSecondary,
  },
  addRow: {
    padding: spacing[16],
    borderRadius: radius[12],
    backgroundColor: colors.bgSubtle,
  },
  addLabel: {
    ...textStyles.body16Regular,
    color: colors.textPrimary,
  },
  amount: {
    gap: spacing[8],
  },
  quickValues: {
    flexDirection: 'row',
    gap: spacing[8],
  },
  quickValue: {
    paddingVertical: fineSpacing[6],
    paddingHorizontal: spacing[12],
    borderRadius: radius.full,
    backgroundColor: colors.bgSubtle,
  },
  quickValueLabel: {
    ...textStyles.caption12Bold,
    color: colors.textAccent,
  },
  options: {
    gap: spacing[8],
  },
});

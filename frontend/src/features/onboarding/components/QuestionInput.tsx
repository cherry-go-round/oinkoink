import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { fineSpacing, spacing } from '@/theme/spacing';

import { formatDotDate, isFutureDate, parseDateInput } from '../dates';
import {
  COUNTED_RELATION_MAX,
  isCountedRelation,
  type Question,
  RELATION_LABELS,
  RELATION_ORDER,
} from '../questions';
import type {
  ChildEntry,
  CountedRelation,
  HouseholdRelation,
  MarriageRegistration,
  OnboardingAnswers,
  OnboardingValues,
} from '../types';
import { AmountField } from './AmountField';
import { CheckLine } from './Checkbox';
import { ChildList } from './ChildList';
import { CountStepperRow } from './CountStepperRow';
import { DateField } from './DateField';
import { OptionRow } from './OptionRow';
import { RegionField } from './RegionField';
import { YesNoCards } from './YesNoCards';

/** 입력이 끝나 저장할 수 있는 값. 아직 덜 입력했거나 잘못됐으면 null. */
export type ValidValue = OnboardingValues[keyof OnboardingValues] | null;

interface QuestionInputProps {
  question: Question;
  answers: OnboardingAnswers;
  today: string;
  onValueChange: (value: ValidValue) => void;
}

/**
 * 화면을 열 때 이미 저장할 수 있는 값. 답한 적이 있으면 그 값이고, 처음이거나 '잘 모르겠어요'였으면 null이다.
 * 인원(1-4-2)은 관계마다 1명으로 시작하므로 처음부터 값이 있다.
 */
export function getInitialValue(question: Question, answers: OnboardingAnswers): ValidValue {
  if (question.input === 'counts') {
    return getInitialCounts(answers);
  }
  const answer = answers[question.id];
  return answer?.status === 'answered' ? answer.value : null;
}

/** 1-4-1에서 고른 관계 중 인원을 셀 관계. 전에 고른 인원이 없으면 1명이다. */
function getInitialCounts(answers: OnboardingAnswers): Record<CountedRelation, number> {
  const relationsAnswer = answers.householdRelations;
  const relations =
    relationsAnswer?.status === 'answered' ? relationsAnswer.value.filter(isCountedRelation) : [];
  const countsAnswer = answers.householdCounts;
  const previous = countsAnswer?.status === 'answered' ? countsAnswer.value : {};
  return Object.fromEntries(
    relations.map((relation) => [relation, previous[relation] ?? 1]),
  ) as Record<CountedRelation, number>;
}

/** 질문 형식에 맞는 입력 부품. 입력이 바뀔 때마다 저장할 수 있는 값(또는 null)을 알린다. */
export function QuestionInput({ question, answers, today, onValueChange }: QuestionInputProps) {
  const initial = getInitialValue(question, answers);

  switch (question.input) {
    case 'date':
      return (
        <PastDateInput
          label={question.fieldLabel ?? ''}
          initial={initial as string | null}
          today={today}
          onValueChange={onValueChange}
        />
      );
    case 'region':
      return <RegionInput initial={initial as string | null} onValueChange={onValueChange} />;
    case 'yesNo':
      return (
        <YesNoInput
          yesLabel={question.yesLabel ?? '네'}
          noLabel={question.noLabel ?? '아니요'}
          initial={initial as boolean | null}
          onValueChange={onValueChange}
        />
      );
    case 'relations':
      return (
        <RelationsInput
          initial={(initial as HouseholdRelation[] | null) ?? []}
          onValueChange={onValueChange}
        />
      );
    case 'counts':
      return <CountsInput answers={answers} onValueChange={onValueChange} />;
    case 'householdRole':
      return (
        <HouseholdRoleInput
          initial={initial as OnboardingValues['householdRole'] | null}
          onValueChange={onValueChange}
        />
      );
    case 'marriageRegistration':
      return (
        <MarriageRegistrationInput
          label={question.fieldLabel ?? ''}
          initial={initial as MarriageRegistration | null}
          today={today}
          onValueChange={onValueChange}
        />
      );
    case 'amount':
      return (
        <AmountInput
          label={question.fieldLabel ?? ''}
          initial={initial as number | null}
          onValueChange={onValueChange}
        />
      );
    case 'children':
      return (
        <ChildrenInput
          initial={(initial as ChildEntry[] | null) ?? []}
          today={today}
          onValueChange={onValueChange}
        />
      );
  }
}

interface InputProps<T> {
  initial: T;
  onValueChange: (value: ValidValue) => void;
}

/** 지난 날짜(오늘 포함)만 받는 날짜 입력. 생년월일·전입일·졸업일·혼인신고일. */
function usePastDateText(initial: string | null, today: string) {
  const [text, setText] = useState(initial === null ? '' : formatDotDate(initial));
  const date = parseDateInput(text);
  let message: string | null = null;
  if (text.length === 10 && date === null) {
    message = '날짜를 다시 확인해 주세요.';
  } else if (date !== null && isFutureDate(date, today)) {
    message = '오늘 이후 날짜는 입력할 수 없어요.';
  }
  return { text, setText, message };
}

function PastDateInput({
  label,
  initial,
  today,
  onValueChange,
}: InputProps<string | null> & { label: string; today: string }) {
  const { text, setText, message } = usePastDateText(initial, today);

  function handleChangeText(next: string) {
    setText(next);
    const date = parseDateInput(next);
    onValueChange(date !== null && !isFutureDate(date, today) ? date : null);
  }

  return <DateField label={label} text={text} onChangeText={handleChangeText} message={message} />;
}

function RegionInput({ initial, onValueChange }: InputProps<string | null>) {
  const [code, setCode] = useState(initial);

  return (
    <RegionField
      value={code}
      onChange={(next) => {
        setCode(next);
        onValueChange(next);
      }}
    />
  );
}

function YesNoInput({
  yesLabel,
  noLabel,
  initial,
  onValueChange,
}: InputProps<boolean | null> & { yesLabel: string; noLabel: string }) {
  const [value, setValue] = useState(initial);

  return (
    <YesNoCards
      yesLabel={yesLabel}
      noLabel={noLabel}
      value={value}
      onChange={(next) => {
        setValue(next);
        onValueChange(next);
      }}
    />
  );
}

function RelationsInput({ initial, onValueChange }: InputProps<HouseholdRelation[]>) {
  const [selected, setSelected] = useState(initial);

  function handleToggle(relation: HouseholdRelation) {
    const next = selected.includes(relation)
      ? selected.filter((item) => item !== relation)
      : RELATION_ORDER.filter((item) => item === relation || selected.includes(item));
    setSelected(next);
    onValueChange(next.length > 0 ? next : null);
  }

  return (
    <View style={styles.list}>
      {RELATION_ORDER.map((relation) => (
        <OptionRow
          key={relation}
          type="checkbox"
          label={RELATION_LABELS[relation]}
          isSelected={selected.includes(relation)}
          onPress={() => handleToggle(relation)}
        />
      ))}
    </View>
  );
}

/** 1-4-1에서 고른 관계 중 인원을 셀 관계만 한 줄씩. */
function CountsInput({
  answers,
  onValueChange,
}: {
  answers: OnboardingAnswers;
  onValueChange: (value: ValidValue) => void;
}) {
  const [counts, setCounts] = useState(() => getInitialCounts(answers));
  const relations = Object.keys(counts) as CountedRelation[];

  function handleChange(relation: CountedRelation, value: number) {
    const next = { ...counts, [relation]: value };
    setCounts(next);
    onValueChange(next);
  }

  return (
    <View style={styles.list}>
      {relations.map((relation) => (
        <CountStepperRow
          key={relation}
          label={RELATION_LABELS[relation]}
          value={counts[relation]}
          min={1}
          max={COUNTED_RELATION_MAX[relation]}
          onChange={(value) => handleChange(relation, value)}
        />
      ))}
    </View>
  );
}

const HOUSEHOLD_ROLES = [
  { value: 'head', label: '세대주' },
  { value: 'member', label: '세대원' },
] as const;

function HouseholdRoleInput({
  initial,
  onValueChange,
}: InputProps<OnboardingValues['householdRole'] | null>) {
  const [value, setValue] = useState(initial);

  return (
    <View style={styles.list}>
      {HOUSEHOLD_ROLES.map((role) => (
        <OptionRow
          key={role.value}
          type="radio"
          label={role.label}
          isSelected={value === role.value}
          onPress={() => {
            setValue(role.value);
            onValueChange(role.value);
          }}
        />
      ))}
    </View>
  );
}

/** 혼인신고일 또는 '아직 혼인신고 전이에요(예비부부)'. 둘 중 하나만 고른다. */
function MarriageRegistrationInput({
  label,
  initial,
  today,
  onValueChange,
}: InputProps<MarriageRegistration | null> & { label: string; today: string }) {
  const { text, setText, message } = usePastDateText(
    initial?.kind === 'registered' ? initial.date : null,
    today,
  );
  const [isEngaged, setIsEngaged] = useState(initial?.kind === 'engaged');

  function handleChangeText(next: string) {
    setText(next);
    setIsEngaged(false);
    const date = parseDateInput(next);
    onValueChange(
      date !== null && !isFutureDate(date, today) ? { kind: 'registered', date } : null,
    );
  }

  function handleEngagedPress() {
    const next = !isEngaged;
    setIsEngaged(next);
    if (next) {
      setText('');
    }
    onValueChange(next ? { kind: 'engaged' } : null);
  }

  return (
    <View style={styles.marriage}>
      <DateField label={label} text={text} onChangeText={handleChangeText} message={message} />
      <CheckLine
        label="아직 혼인신고 전이에요 (예비부부)"
        isChecked={isEngaged}
        onPress={handleEngagedPress}
      />
    </View>
  );
}

function AmountInput({
  label,
  initial,
  onValueChange,
}: InputProps<number | null> & { label: string }) {
  const [value, setValue] = useState(initial);

  return (
    <AmountField
      label={label}
      value={value}
      onChange={(next) => {
        setValue(next);
        onValueChange(next !== null && next > 0 ? next : null);
      }}
    />
  );
}

function ChildrenInput({
  initial,
  today,
  onValueChange,
}: InputProps<ChildEntry[]> & { today: string }) {
  const [children, setChildren] = useState(initial);

  return (
    <ChildList
      today={today}
      value={children}
      onChange={(next) => {
        setChildren(next);
        onValueChange(next.length > 0 ? next : null);
      }}
    />
  );
}

const styles = StyleSheet.create({
  list: {
    gap: fineSpacing[10],
  },
  marriage: {
    gap: spacing[12],
  },
});

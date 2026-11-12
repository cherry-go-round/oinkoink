import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { AmountField } from '@/components/form/AmountField';
import { CheckLine } from '@/components/form/Checkbox';
import { CountField } from '@/components/form/CountField';
import { DateField } from '@/components/form/DateField';
import { OptionRow } from '@/components/form/OptionRow';
import { RegionField } from '@/components/form/RegionField';
import { YesNoCards } from '@/components/form/YesNoCards';
import { fineSpacing, spacing } from '@/theme/spacing';
import { formatDotDate } from '@/utils/date';
import { isFutureDate, parseDateInput } from '@/utils/dateInput';

import {
  COUNTED_RELATION_MAX,
  DISABLED_MEMBER_LABELS,
  isCountedRelation,
  type Question,
  RELATION_LABELS,
  RELATION_ORDER,
  WELFARE_LABELS,
} from '../questions';
import type {
  ChildEntry,
  CountedRelation,
  DisabledMember,
  HouseholdRelation,
  MarriageRegistration,
  OnboardingAnswers,
  OnboardingValues,
  SubscriptionAccount,
  WelfareStatus,
} from '../types';
import { ChildList } from './ChildList';
import { CountStepperRow } from './CountStepperRow';
import { ExclusiveChoiceList } from './ExclusiveChoiceList';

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
  if (answer?.status === 'answered') {
    return answer.value;
  }
  // 청약통장 정보는 칸을 다 비워도 넘어갈 수 있다(빈 칸 = 잘 모르겠어요).
  return question.input === 'subscription' ? EMPTY_SUBSCRIPTION : null;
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
          prefix={question.amountPrefix}
          allowsZero={question.id === 'totalAssets'}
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
    case 'income':
      return (
        <IncomeInput
          label={question.fieldLabel ?? ''}
          prefix={question.amountPrefix}
          initial={initial as number | null}
          onValueChange={onValueChange}
        />
      );
    case 'welfare':
      return (
        <ChoiceListInput
          options={WELFARE_OPTIONS}
          noneLabel="해당 없음"
          nonePosition="first"
          initial={initial as WelfareStatus[] | null}
          onValueChange={onValueChange}
        />
      );
    case 'disabledMembers':
      return (
        <ChoiceListInput
          options={DISABLED_MEMBER_OPTIONS}
          noneLabel="없음"
          initial={initial as DisabledMember[] | null}
          onValueChange={onValueChange}
        />
      );
    case 'subscription':
      return (
        <SubscriptionInput
          initial={initial as SubscriptionAccount}
          today={today}
          onValueChange={onValueChange}
        />
      );
  }
}

const WELFARE_OPTIONS = (Object.keys(WELFARE_LABELS) as WelfareStatus[]).map((value) => ({
  value,
  label: WELFARE_LABELS[value],
}));

const DISABLED_MEMBER_OPTIONS = (Object.keys(DISABLED_MEMBER_LABELS) as DisabledMember[]).map(
  (value) => ({ value, label: DISABLED_MEMBER_LABELS[value] }),
);

const EMPTY_SUBSCRIPTION: SubscriptionAccount = {
  joinDate: null,
  paymentCount: null,
  paymentAmount: null,
};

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
    <View style={styles.stack}>
      <DateField label={label} text={text} onChangeText={handleChangeText} message={message} />
      <CheckLine
        label="아직 혼인신고 전이에요 (예비부부)"
        isChecked={isEngaged}
        onPress={handleEngagedPress}
      />
    </View>
  );
}

/** 금액 입력. 자산은 0원도 답이지만, '있다'고 답한 뒤 묻는 소득·차량가액은 0원을 받지 않는다. */
function AmountInput({
  label,
  prefix,
  allowsZero = false,
  initial,
  onValueChange,
}: InputProps<number | null> & { label: string; prefix?: string; allowsZero?: boolean }) {
  const [value, setValue] = useState(initial);

  return (
    <AmountField
      label={label}
      prefix={prefix}
      value={value}
      onChange={(next) => {
        setValue(next);
        onValueChange(next !== null && (allowsZero || next > 0) ? next : null);
      }}
    />
  );
}

/** 본인 소득(6-1). 금액을 치거나 '소득이 없어요'를 체크한다(0원). */
function IncomeInput({
  label,
  prefix,
  initial,
  onValueChange,
}: InputProps<number | null> & { label: string; prefix?: string }) {
  const [value, setValue] = useState(initial === 0 ? null : initial);
  const [hasNoIncome, setHasNoIncome] = useState(initial === 0);

  function handleAmountChange(next: number | null) {
    setValue(next);
    setHasNoIncome(false);
    onValueChange(next !== null && next > 0 ? next : null);
  }

  function handleNoIncomePress() {
    const next = !hasNoIncome;
    setHasNoIncome(next);
    if (next) {
      setValue(null);
    }
    onValueChange(next ? 0 : null);
  }

  return (
    <View style={styles.stack}>
      <AmountField label={label} prefix={prefix} value={value} onChange={handleAmountChange} />
      <CheckLine label="소득이 없어요" isChecked={hasNoIncome} onPress={handleNoIncomePress} />
    </View>
  );
}

function ChoiceListInput<T extends string>({
  options,
  noneLabel,
  nonePosition,
  initial,
  onValueChange,
}: InputProps<T[] | null> & {
  options: { value: T; label: string }[];
  noneLabel: string;
  nonePosition?: 'first' | 'last';
}) {
  const [value, setValue] = useState(initial);

  return (
    <ExclusiveChoiceList
      options={options}
      noneLabel={noneLabel}
      nonePosition={nonePosition}
      value={value}
      onChange={(next) => {
        setValue(next);
        onValueChange(next as ValidValue);
      }}
    />
  );
}

/** 청약통장 정보(8-1-1). 세 칸 모두 비워도 되고, 빈 칸은 null(잘 모르겠어요)로 남긴다. */
function SubscriptionInput({
  initial,
  today,
  onValueChange,
}: InputProps<SubscriptionAccount> & { today: string }) {
  const { text, setText, message } = usePastDateText(initial.joinDate, today);
  const [account, setAccount] = useState(initial);

  function updateAccount(next: SubscriptionAccount, isDateValid: boolean) {
    setAccount(next);
    onValueChange(isDateValid ? next : null);
  }

  function handleDateChange(next: string) {
    setText(next);
    const date = parseDateInput(next);
    const isValid = next === '' || (date !== null && !isFutureDate(date, today));
    updateAccount({ ...account, joinDate: isValid && next !== '' ? date : null }, isValid);
  }

  const isDateValid = message === null && (text === '' || parseDateInput(text) !== null);

  return (
    <View style={styles.stack}>
      <DateField label="가입일" text={text} onChangeText={handleDateChange} message={message} />
      <CountField
        label="인정 납입 횟수"
        unit="회"
        value={account.paymentCount}
        onChange={(paymentCount) => updateAccount({ ...account, paymentCount }, isDateValid)}
      />
      <AmountField
        label="인정 납입금액"
        value={account.paymentAmount}
        onChange={(paymentAmount) => updateAccount({ ...account, paymentAmount }, isDateValid)}
      />
    </View>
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
  // 입력칸 여러 개를 쌓을 때(혼인신고일+예비부부, 소득+소득 없음, 청약통장 세 칸)
  stack: {
    gap: spacing[12],
  },
});

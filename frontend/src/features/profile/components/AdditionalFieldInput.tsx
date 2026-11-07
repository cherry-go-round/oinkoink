import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { ChoiceChips } from '@/features/additionalQuestions/components/ChoiceChips';
import { canAnswerUnknown } from '@/features/additionalQuestions/unknownPolicy';
import { AmountField } from '@/features/onboarding/components/AmountField';
import { CheckLine } from '@/features/onboarding/components/Checkbox';
import { CountField } from '@/features/onboarding/components/CountField';
import { DateField } from '@/features/onboarding/components/DateField';
import { OptionRow } from '@/features/onboarding/components/OptionRow';
import { RegionField } from '@/features/onboarding/components/RegionField';
import {
  formatDateInput,
  formatDotDate,
  isFutureDate,
  parseDateInput,
} from '@/features/onboarding/dates';
import type { ProfileItem } from '@/features/onboarding/profileMapping';
import { colors } from '@/theme/colors';
import { spacing } from '@/theme/spacing';
import { textStyles } from '@/theme/typography';

import type { AdditionalField } from '../additionalFields';

const INVALID_DATE_MESSAGE = '날짜를 다시 확인해 주세요.';

interface AdditionalFieldInputProps {
  fieldKey: string;
  field: AdditionalField;
  /** 아직 답하지 않았으면 undefined */
  item: ProfileItem | undefined;
  today: string;
  /** 저장할 수 있는 답. 아직 덜 입력했으면 null */
  onChange: (item: ProfileItem | null) => void;
}

/** 추가 질문 칸 하나의 입력. 형식은 추가 질문 시트와 같은 부품을 쓴다. */
export function AdditionalFieldInput({
  fieldKey,
  field,
  item,
  today,
  onChange,
}: AdditionalFieldInputProps) {
  const isUnknown = item?.state === 'UNKNOWN';

  function handleValueChange(value: unknown) {
    onChange(value === null ? null : { key: fieldKey, state: 'ANSWERED', value });
  }

  return (
    <View style={styles.container}>
      {field.type === 'AMOUNT' ? null : <Text style={styles.label}>{field.label}</Text>}
      {isUnknown ? null : (
        <FieldValueInput field={field} item={item} today={today} onChange={handleValueChange} />
      )}
      {canAnswerUnknown(field.questionCode, field.allowUnknown) ? (
        <CheckLine
          label="잘 모르겠어요"
          isChecked={isUnknown}
          onPress={() =>
            onChange(isUnknown ? null : { key: fieldKey, state: 'UNKNOWN', value: null })
          }
        />
      ) : null}
    </View>
  );
}

interface FieldValueInputProps {
  field: AdditionalField;
  item: ProfileItem | undefined;
  today: string;
  onChange: (value: unknown) => void;
}

function FieldValueInput({ field, item, today, onChange }: FieldValueInputProps) {
  const value = item?.state === 'ANSWERED' ? item.value : null;

  switch (field.type) {
    case 'DATE':
      return <DateInput value={value as string | null} today={today} onChange={onChange} />;
    case 'AMOUNT':
      return <AmountField label={field.label} value={value as number | null} onChange={onChange} />;
    case 'NUMBER':
      return (
        <CountField
          label=""
          unit={field.unit ?? ''}
          value={value as number | null}
          onChange={onChange}
        />
      );
    case 'REGION':
      return <RegionField value={value as string | null} onChange={onChange} />;
    case 'YES_NO':
      return (
        <ChoiceChips
          options={[
            { value: true, label: '네' },
            { value: false, label: '아니요' },
          ]}
          value={typeof value === 'boolean' ? value : null}
          onChange={onChange}
        />
      );
    case 'SINGLE_CHOICE':
      return (
        <View style={styles.options}>
          {field.options?.map((option) => (
            <OptionRow
              key={option.code}
              label={option.label}
              type="radio"
              isSelected={value === option.code}
              onPress={() => onChange(option.code)}
            />
          ))}
        </View>
      );
    case 'MULTI_CHOICE': {
      const codes = (value as string[] | null) ?? [];
      return (
        <View style={styles.options}>
          {field.options?.map((option) => (
            <OptionRow
              key={option.code}
              label={option.label}
              type="checkbox"
              isSelected={codes.includes(option.code)}
              onPress={() =>
                onChange(
                  codes.includes(option.code)
                    ? codes.filter((code) => code !== option.code)
                    : [...codes, option.code],
                )
              }
            />
          ))}
        </View>
      );
    }
  }
}

interface DateInputProps {
  value: string | null;
  today: string;
  onChange: (value: string | null) => void;
}

function DateInput({ value, today, onChange }: DateInputProps) {
  const [text, setText] = useState(value === null ? '' : formatDotDate(value));
  const date = parseDateInput(text);
  const isInvalid = text.length === 10 && (date === null || isFutureDate(date, today));

  function handleChangeText(nextText: string) {
    const formatted = formatDateInput(nextText);
    setText(formatted);
    const nextDate = parseDateInput(formatted);
    onChange(nextDate !== null && !isFutureDate(nextDate, today) ? nextDate : null);
  }

  return (
    <DateField
      label=""
      text={text}
      onChangeText={handleChangeText}
      message={isInvalid ? INVALID_DATE_MESSAGE : null}
    />
  );
}

const styles = StyleSheet.create({
  container: {
    gap: spacing[8],
  },
  label: {
    ...textStyles.body14Medium,
    color: colors.textPrimary,
  },
  options: {
    gap: spacing[8],
  },
});

import { useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput } from 'react-native';

import { FieldBox, fieldTextStyle } from '@/features/onboarding/components/FieldBox';
import { colors } from '@/theme/colors';
import { textStyles } from '@/theme/typography';

import {
  canLeaveManualInput,
  isSameStatusChoice,
  isValidNoticeUrl,
  listProgressOptions,
} from '../flow';
import { getStatusChoiceLabel, TERMINATION_LABELS } from '../labels';
import type { ManualNoticeInput, RecordStatusChoice, RecordTerminationReason } from '../types';
import { ChoiceSheet, type SheetChoice } from './ChoiceSheet';
import { GuideCard, NoticeSummaryCard, SummaryRow } from './RecordCards';
import { StepLayout } from './StepLayout';

const MANUAL_GUIDE_TITLE = '직접 입력한 기록은';
const MANUAL_GUIDE_DESCRIPTION = '자동 일정·서류·중복신청 안내를 제공하지 않아요.';

const TERMINATION_REASONS: readonly RecordTerminationReason[] = [
  'NOT_SELECTED',
  'WITHDRAWN',
  'OTHER',
];

interface ManualInputStepProps {
  input: ManualNoticeInput;
  onInputChange: (input: ManualNoticeInput) => void;
  onNextPress: () => void;
}

/** 직접 입력 1/2(Figma `971:1567`). 공고명과 현재 상태만 있으면 넘어갈 수 있다. */
export function ManualInputStep({ input, onInputChange, onNextPress }: ManualInputStepProps) {
  const [isStatusSheetOpen, setIsStatusSheetOpen] = useState(false);

  function listStatusChoices(): SheetChoice[] {
    const choices: { key: string; choice: RecordStatusChoice; label?: string }[] = [
      ...listProgressOptions(null).map(({ status }) => ({
        key: status,
        choice: { kind: 'PROGRESS', status } as const,
      })),
      ...TERMINATION_REASONS.map((reason) => ({
        key: reason,
        choice: { kind: 'TERMINATED', reason } as const,
        label: `종료 · ${TERMINATION_LABELS[reason]}`,
      })),
      {
        key: 'UNKNOWN',
        choice: { kind: 'PROGRESS', status: 'UNKNOWN' },
        label: '잘 모르겠어요',
      },
    ];
    return choices.map(({ key, choice, label }) => ({
      key,
      label: label ?? getStatusChoiceLabel(choice),
      isSelected: isSameStatusChoice(input.statusChoice, choice),
      onPress: () => onInputChange({ ...input, statusChoice: choice }),
    }));
  }

  return (
    <StepLayout
      title="공고를 직접 입력해 주세요"
      description="공고명과 현재 상태만 있으면 돼요. 나머지는 나중에 채워도 돼요."
      buttonLabel="다음"
      isButtonDisabled={!canLeaveManualInput(input)}
      onButtonPress={onNextPress}
    >
      <TextField
        label="공고명 *"
        value={input.name}
        placeholder="공고명을 입력해 주세요"
        onChangeText={(name) => onInputChange({ ...input, name })}
      />
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="현재 상태 선택"
        onPress={() => setIsStatusSheetOpen(true)}
      >
        <FieldBox label="현재 상태 *">
          <Text style={[styles.value, !input.statusChoice && styles.placeholder]}>
            {input.statusChoice ? getStatusChoiceLabel(input.statusChoice) : '선택해 주세요'}
          </Text>
          <Text style={styles.arrow}>▾</Text>
        </FieldBox>
      </Pressable>
      <TextField
        label="공급기관 · 선택"
        value={input.agency}
        placeholder="LH"
        onChangeText={(agency) => onInputChange({ ...input, agency })}
      />
      <TextField
        label="공고 링크 · 선택"
        value={input.url}
        placeholder="공고문 주소 붙여넣기"
        message={isValidNoticeUrl(input.url) ? null : 'http로 시작하는 주소를 입력해 주세요.'}
        onChangeText={(url) => onInputChange({ ...input, url })}
      />
      <GuideCard title={MANUAL_GUIDE_TITLE} description={MANUAL_GUIDE_DESCRIPTION} />
      {isStatusSheetOpen ? (
        <ChoiceSheet
          title="현재 상태"
          choices={listStatusChoices()}
          onClose={() => setIsStatusSheetOpen(false)}
        />
      ) : null}
    </StepLayout>
  );
}

interface TextFieldProps {
  label: string;
  value: string;
  placeholder: string;
  message?: string | null;
  onChangeText: (value: string) => void;
}

function TextField({ label, value, placeholder, message, onChangeText }: TextFieldProps) {
  const [isFocused, setIsFocused] = useState(false);

  return (
    <FieldBox label={label} isFocused={isFocused} message={message}>
      <TextInput
        value={value}
        onChangeText={onChangeText}
        onFocus={() => setIsFocused(true)}
        onBlur={() => setIsFocused(false)}
        placeholder={placeholder}
        placeholderTextColor={colors.iconInactive}
        autoCapitalize="none"
        accessibilityLabel={label}
        style={styles.input}
      />
    </FieldBox>
  );
}

interface ManualConfirmStepProps {
  input: ManualNoticeInput;
  statusChoice: RecordStatusChoice;
  isRegistering: boolean;
  isRegisterFailed: boolean;
  onRegisterPress: () => void;
}

/** 직접 입력 2/2(Figma `1012:2480`). */
export function ManualConfirmStep({
  input,
  statusChoice,
  isRegistering,
  isRegisterFailed,
  onRegisterPress,
}: ManualConfirmStepProps) {
  const agency = input.agency.trim();

  return (
    <StepLayout
      title="등록 내용을 확인해 주세요"
      description="언제든지 신청 상세에서 수정할 수 있어요."
      buttonLabel="등록하기"
      isButtonDisabled={isRegistering}
      onButtonPress={onRegisterPress}
      errorMessage={isRegisterFailed ? '등록하지 못했어요. 다시 시도해 주세요.' : null}
    >
      <NoticeSummaryCard
        variant="info"
        title={input.name.trim()}
        subtitle={agency ? `${agency} · 직접 입력` : '직접 입력'}
      />
      <SummaryRow label="현재 상태" value={getStatusChoiceLabel(statusChoice)} />
      <SummaryRow label="공고 링크" value={input.url.trim() || '미입력'} />
      <GuideCard title={MANUAL_GUIDE_TITLE} description={MANUAL_GUIDE_DESCRIPTION} />
    </StepLayout>
  );
}

const styles = StyleSheet.create({
  input: {
    ...fieldTextStyle,
    flex: 1,
    alignSelf: 'stretch',
  },
  value: {
    ...fieldTextStyle,
    flex: 1,
  },
  placeholder: {
    color: colors.iconInactive,
  },
  arrow: {
    ...textStyles.caption12Regular,
    color: colors.textSecondary,
  },
});

import { StyleSheet, Text } from 'react-native';

import { ChoiceRow } from '@/components/ChoiceRow';
import type { StatusFlow } from '@/features/home/types';
import { colors } from '@/theme/colors';
import { spacing } from '@/theme/spacing';
import { textStyles } from '@/theme/typography';

import { isSameStatusChoice, listProgressOptions } from '../flow';
import { TERMINATION_LABELS } from '../labels';
import type { RecordStatusChoice, RecordTerminationReason } from '../types';
import { StepLayout } from './StepLayout';

const TERMINATION_REASONS: readonly RecordTerminationReason[] = [
  'NOT_SELECTED',
  'WITHDRAWN',
  'OTHER',
];

const UNKNOWN_CHOICE: RecordStatusChoice = { kind: 'PROGRESS', status: 'UNKNOWN' };

interface CurrentStatusStepProps {
  statusFlow: StatusFlow | null;
  statusChoice: RecordStatusChoice | null;
  onStatusChoiceChange: (choice: RecordStatusChoice) => void;
  onNextPress: () => void;
}

/** ③ 현재 상태 선택(Figma `971:1535`). 임의 기본값 없이 비워 두고 회원이 고른다. */
export function CurrentStatusStep({
  statusFlow,
  statusChoice,
  onStatusChoiceChange,
  onNextPress,
}: CurrentStatusStepProps) {
  return (
    <StepLayout
      title="현재 어디까지 진행했나요?"
      description="공고 절차에 맞는 상태만 보여드려요."
      buttonLabel="다음"
      isButtonDisabled={statusChoice === null}
      onButtonPress={onNextPress}
    >
      {listProgressOptions(statusFlow).map(({ status, label }) => {
        const choice: RecordStatusChoice = { kind: 'PROGRESS', status };
        return (
          <ChoiceRow
            key={status}
            label={label}
            isSelected={isSameStatusChoice(statusChoice, choice)}
            onPress={() => onStatusChoiceChange(choice)}
          />
        );
      })}
      <Text style={styles.groupLabel}>종료 · 사유를 하나 골라요</Text>
      {TERMINATION_REASONS.map((reason) => {
        const choice: RecordStatusChoice = { kind: 'TERMINATED', reason };
        return (
          <ChoiceRow
            key={reason}
            label={TERMINATION_LABELS[reason]}
            isSelected={isSameStatusChoice(statusChoice, choice)}
            onPress={() => onStatusChoiceChange(choice)}
          />
        );
      })}
      <ChoiceRow
        label="잘 모르겠어요"
        isSelected={isSameStatusChoice(statusChoice, UNKNOWN_CHOICE)}
        onPress={() => onStatusChoiceChange(UNKNOWN_CHOICE)}
      />
    </StepLayout>
  );
}

const styles = StyleSheet.create({
  groupLabel: {
    ...textStyles.caption12Regular,
    marginTop: spacing[4],
    color: colors.textSecondary,
  },
});

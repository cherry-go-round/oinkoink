import { StyleSheet, Text, View } from 'react-native';

import type { TossfaceName } from '@/components/Tossface';
import type { StatusFlow } from '@/features/home/types';
import { colors } from '@/theme/colors';
import { spacing } from '@/theme/spacing';
import { textStyles } from '@/theme/typography';
import type { HousingApplicationStatus } from '@/utils/statusFlow';

import { isSameStatusChoice, listProgressOptions } from '../flow';
import { STATUS_DESCRIPTIONS, TERMINATION_LABELS } from '../labels';
import type { RecordStatusChoice, RecordTerminationReason } from '../types';
import { RecordChoiceRow } from './RecordChoiceRow';
import { StepLayout } from './StepLayout';

/** 「이 외」 칸. 「그 외 종료」는 등록 때 묻지 않는다(Figma 08 「공고 상세에서 진입 · 확정」, -842). */
const TERMINATION_REASONS: readonly RecordTerminationReason[] = ['NOT_SELECTED', 'WITHDRAWN'];

/** 진행 단계 줄 앞 토스페이스. 입주대상자 선정(물색형)은 당첨과 같은 그림이다. */
const STATUS_TOSSFACES: Partial<Record<HousingApplicationStatus, TossfaceName>> = {
  SUBMITTED: 'memo',
  DOCUMENT_TARGET: 'page-facing-up',
  SELECTED: 'trophy',
  HOUSING_SELECTED: 'trophy',
  RESERVE: 'hourglass-not-done',
  CONTRACTED: 'house-with-garden',
};

interface CurrentStatusStepProps {
  statusFlow: StatusFlow | null;
  statusChoice: RecordStatusChoice | null;
  onStatusChoiceChange: (choice: RecordStatusChoice) => void;
  onNextPress: () => void;
}

/**
 * ③ 현재 상태(Figma 08 「공고 상세에서 진입 · 확정」 `2906:22066`). 임의 기본값 없이 비워 두고 회원이 고른다.
 * 진행 단계마다 토스페이스와 풀이 한 줄, 아래 「이 외」에 미선정·취소·포기 반쪽 칸. 「모르겠어요」는 두지 않는다.
 */
export function CurrentStatusStep({
  statusFlow,
  statusChoice,
  onStatusChoiceChange,
  onNextPress,
}: CurrentStatusStepProps) {
  const progressOptions = listProgressOptions(statusFlow).filter(
    ({ status }) => status !== 'UNKNOWN',
  );

  return (
    <StepLayout
      title="지금 어느 단계인가요?"
      description="기관에서 받은 마지막 안내를 기준으로 골라 주세요."
      buttonLabel="다음"
      isButtonDisabled={statusChoice === null}
      onButtonPress={onNextPress}
    >
      {progressOptions.map(({ status, label }) => {
        const choice: RecordStatusChoice = { kind: 'PROGRESS', status };
        return (
          <RecordChoiceRow
            key={status}
            label={label}
            description={STATUS_DESCRIPTIONS[status]}
            tossface={STATUS_TOSSFACES[status]}
            isSelected={isSameStatusChoice(statusChoice, choice)}
            onPress={() => onStatusChoiceChange(choice)}
          />
        );
      })}
      <Text style={styles.groupLabel}>이 외</Text>
      <View style={styles.halfRow}>
        {TERMINATION_REASONS.map((reason) => {
          const choice: RecordStatusChoice = { kind: 'TERMINATED', reason };
          return (
            <View key={reason} style={styles.half}>
              <RecordChoiceRow
                label={TERMINATION_LABELS[reason]}
                isSelected={isSameStatusChoice(statusChoice, choice)}
                onPress={() => onStatusChoiceChange(choice)}
              />
            </View>
          );
        })}
      </View>
    </StepLayout>
  );
}

const styles = StyleSheet.create({
  groupLabel: {
    ...textStyles.caption12Regular,
    marginTop: spacing[4],
    color: colors.textSecondary,
  },
  halfRow: {
    flexDirection: 'row',
    gap: spacing[8],
  },
  half: {
    flex: 1,
  },
});

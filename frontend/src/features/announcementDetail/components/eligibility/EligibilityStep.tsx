import { StyleSheet, Text, View } from 'react-native';

import { Badge } from '@/components/Badge';
import { colors } from '@/theme/colors';
import { fineSpacing, radius, spacing } from '@/theme/spacing';
import { textStyles } from '@/theme/typography';

import { CONDITION_BADGES, getConditionName, getEligibilityStepCopy } from '../../labels';
import type { ConditionsResponse, EligibilityCondition, TrackResult } from '../../types';
import { InputButton } from '../InputButton';
import { JourneyStep } from '../journey/JourneyStep';
import { ConditionDetails, DetailLine } from './ConditionDetails';
import { ConditionRow } from './ConditionRow';

interface EligibilityStepProps {
  trackResult: TrackResult;
  conditions: ConditionsResponse;
  /** 다음 단계가 있으면 false. 세로선을 이어 그린다 */
  isLast?: boolean;
  onInputPress: (condition: EligibilityCondition) => void;
  onNoticeOpenPress: () => void;
}

// 할 일 먼저, 그다음 막힌 조건, 해당 없음. 충족한 조건은 맨 아래 한 줄로 접는다.
const ROW_ORDER: EligibilityCondition['result'][] = [
  'NEEDS_REVIEW',
  'NEEDS_INPUT',
  'NOT_MET',
  'NOT_APPLICABLE',
];

/**
 * 선정 과정 1단계 신청 자격(Figma `760:1116`·`760:1597`·`784:1166`).
 * 공통 조건만 보여 주고, 순위 조건은 2단계(-202)가 보여 준다.
 */
export function EligibilityStep({
  trackResult,
  conditions,
  isLast = false,
  onInputPress,
  onNoticeOpenPress,
}: EligibilityStepProps) {
  const commonConditions = conditions.conditions.filter(
    (condition) => condition.scope.kind === 'COMMON',
  );
  const rankConditions = conditions.conditions.filter(
    (condition) => condition.scope.kind === 'RANK',
  );
  const copy = getEligibilityStepCopy(
    trackResult,
    commonConditions,
    conditions.rankGroups,
    rankConditions,
  );
  const listedConditions = ROW_ORDER.flatMap((result) =>
    commonConditions.filter((condition) => condition.result === result),
  );
  const metConditions = commonConditions.filter((condition) => condition.result === 'MET');

  return (
    <JourneyStep
      number={1}
      state={copy.state}
      label="신청 자격"
      result={copy.result}
      isResultError={copy.isResultError}
      description={copy.description}
      isLast={isLast}
    >
      {commonConditions.length > 0 ? (
        <View style={styles.list}>
          {listedConditions.map((condition) =>
            condition.result === 'NEEDS_INPUT' ? (
              <ConditionRow
                key={condition.conditionId}
                name={getConditionName(condition)}
                trailing={<InputButton onPress={() => onInputPress(condition)} />}
                onPress={() => onInputPress(condition)}
              />
            ) : (
              <ConditionRow
                key={condition.conditionId}
                name={getConditionName(condition)}
                isMuted={condition.result === 'NOT_APPLICABLE'}
                trailing={
                  <Badge
                    label={CONDITION_BADGES[condition.result].label}
                    tone={CONDITION_BADGES[condition.result].tone}
                  />
                }
                details={
                  <ConditionDetails condition={condition} onNoticeOpenPress={onNoticeOpenPress} />
                }
              />
            ),
          )}
          {metConditions.length > 0 ? (
            <ConditionRow
              name={`충족한 조건 ${metConditions.length}개`}
              trailing={<Badge label="충족" tone="success" />}
              details={
                <View style={styles.metList}>
                  {metConditions.map((condition) => (
                    <DetailLine
                      key={condition.conditionId}
                      label={getConditionName(condition)}
                      value={condition.sourceLabel}
                    />
                  ))}
                </View>
              }
            />
          ) : null}
        </View>
      ) : (
        <Text style={styles.empty}>이 유형에서 확인한 공통 조건이 없어요.</Text>
      )}
    </JourneyStep>
  );
}

const styles = StyleSheet.create({
  list: {
    paddingVertical: fineSpacing[2],
    paddingHorizontal: fineSpacing[14],
    borderRadius: radius[14],
    backgroundColor: colors.bgSubtle,
  },
  metList: {
    gap: spacing[8],
  },
  empty: {
    ...textStyles.caption12Regular,
    color: colors.textMuted,
  },
});

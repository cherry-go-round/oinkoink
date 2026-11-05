import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Badge } from '@/components/Badge';
import type { EvidenceTarget } from '@/features/evidence/types';
import { colors } from '@/theme/colors';
import { fineSpacing, radius, spacing } from '@/theme/spacing';
import { textStyles } from '@/theme/typography';

import {
  CONDITION_BADGES,
  getComparisonText,
  getConditionName,
  getRankStepCopy,
  hasInputQuestions,
} from '../../labels';
import type { EligibilityCondition, RankingResponse } from '../../types';
import { ConditionDetails } from '../eligibility/ConditionDetails';
import { ConditionRow } from '../eligibility/ConditionRow';
import { InputButton } from '../InputButton';
import { JourneyStep } from '../journey/JourneyStep';
import { RankLadder } from '../journey/RankLadder';

interface RankStepProps {
  number: number;
  rank: RankingResponse['rank'];
  /** A3의 순위 조건(scope RANK) */
  rankConditions: EligibilityCondition[];
  /** A5 순위 수. 막대 칸 수 */
  levelCount: number;
  isLast: boolean;
  onInputPress: (condition: EligibilityCondition) => void;
  onEvidencePress: (target: EvidenceTarget) => void;
}

/** 선정 과정 순위 단계(Figma `760:1116` 2단계, `792:1195` B·G·H). */
export function RankStep({
  number,
  rank,
  rankConditions,
  levelCount,
  isLast,
  onInputPress,
  onEvidencePress,
}: RankStepProps) {
  const copy = getRankStepCopy(rank, rankConditions, levelCount);
  // 내 순위와 확인 중인 더 높은 순위의 조건만 보여 준다.
  const pendingRanks = rank.pendingHigherRanks.map((pending) => pending.rank);
  const visibleConditions = rankConditions.filter(
    (condition) =>
      rank.value === null ||
      condition.scope.rank === rank.value ||
      pendingRanks.includes(condition.scope.rank ?? -1),
  );

  return (
    <JourneyStep
      number={number}
      state={copy.state}
      label="순위"
      result={copy.result}
      isResultError={copy.isResultError}
      description={copy.description ?? undefined}
      isLast={isLast}
    >
      <View style={styles.body}>
        {copy.ladder.length > 0 ? <RankLadder cells={copy.ladder} /> : null}
        {visibleConditions.length > 0 ? (
          <View style={styles.list}>
            {visibleConditions.map((condition) => {
              if (hasInputQuestions(condition.linkAction)) {
                return (
                  <ConditionRow
                    key={condition.conditionId}
                    name={getConditionName(condition)}
                    trailing={<InputButton onPress={() => onInputPress(condition)} />}
                    onPress={() => onInputPress(condition)}
                  />
                );
              }
              const userText = getComparisonText(
                condition.comparison,
                condition.sourceLabel,
              ).userText;
              return (
                <ConditionRow
                  key={condition.conditionId}
                  name={getConditionName(condition)}
                  trailing={
                    condition.result === 'MET' && userText ? (
                      <Text style={styles.value}>{userText}</Text>
                    ) : (
                      <Badge
                        label={CONDITION_BADGES[condition.result].label}
                        tone={CONDITION_BADGES[condition.result].tone}
                      />
                    )
                  }
                  details={
                    <ConditionDetails condition={condition} onEvidencePress={onEvidencePress} />
                  }
                />
              );
            })}
          </View>
        ) : null}
        {rank.evidenceCount > 0 && visibleConditions.length === 0 ? (
          <Pressable
            accessibilityRole="link"
            onPress={() =>
              onEvidencePress({ subjectType: 'RANK', subjectId: null, title: '순위', result: null })
            }
            hitSlop={spacing[8]}
          >
            <Text style={styles.link}>공고문에서 보기 ›</Text>
          </Pressable>
        ) : null}
      </View>
    </JourneyStep>
  );
}

const styles = StyleSheet.create({
  body: {
    gap: spacing[12],
  },
  list: {
    paddingVertical: fineSpacing[2],
    paddingHorizontal: fineSpacing[14],
    borderRadius: radius[14],
    backgroundColor: colors.bgSubtle,
  },
  value: {
    ...textStyles.caption12Regular,
    color: colors.textSecondary,
  },
  link: {
    ...textStyles.caption12Bold,
    color: colors.textAccent,
  },
});

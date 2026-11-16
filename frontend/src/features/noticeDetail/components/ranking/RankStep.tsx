import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Badge } from '@/components/Badge';
import { LinkLabel } from '@/components/LinkLabel';
import type { EvidenceTarget } from '@/features/evidence/types';
import { colors } from '@/theme/colors';
import { fineSpacing, radius, spacing } from '@/theme/spacing';
import { textStyles } from '@/theme/typography';

import {
  getConditionBadge,
  getComparisonText,
  getRankConditionName,
  getRankStepCopy,
  hasInputQuestions,
} from '../../labels';
import type { EligibilityCondition, RankingResponse } from '../../types';
import { ConditionDetails } from '../eligibility/ConditionDetails';
import { ConditionRow } from '../eligibility/ConditionRow';
import { InputButton } from '../InputButton';
import { JourneyStep } from '../journey/JourneyStep';

interface RankStepProps {
  number: number;
  rank: RankingResponse['rank'];
  /** A3의 순위 조건(scope RANK) */
  rankConditions: EligibilityCondition[];
  /** A3의 공통 조건(scope COMMON). 줄로 그리지는 않고, 순위가 미정인 이유를 찾는 데만 쓴다(-847) */
  commonConditions: EligibilityCondition[];
  isLast: boolean;
  onInputPress: (condition: EligibilityCondition) => void;
  /** 「공고문에서 확인하기 ›」. 공고문 파일이 없는 공고는 넘기지 않아 링크를 그리지 않는다(-813) */
  onEvidencePress?: (target: EvidenceTarget) => void;
}

/**
 * 선정 과정 순위 단계(Figma `760:1116` 2단계, `792:1195` B·G·H).
 * 1~n순위 막대는 없앴다(-479). 결과 줄·설명과 순위를 붙인 조건 줄로 보여 준다.
 */
export function RankStep({
  number,
  rank,
  rankConditions,
  commonConditions,
  isLast,
  onInputPress,
  onEvidencePress,
}: RankStepProps) {
  const copy = getRankStepCopy(rank, rankConditions, commonConditions);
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
        {visibleConditions.length > 0 ? (
          <View style={styles.list}>
            {visibleConditions.map((condition) => {
              if (hasInputQuestions(condition.linkAction)) {
                return (
                  <ConditionRow
                    key={condition.conditionId}
                    name={getRankConditionName(condition)}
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
                  name={getRankConditionName(condition)}
                  trailing={
                    condition.result === 'MET' && userText ? (
                      <Text style={styles.value}>{userText}</Text>
                    ) : (
                      <Badge {...getConditionBadge(condition)} />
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
        {rank.evidenceCount > 0 && visibleConditions.length === 0 && onEvidencePress ? (
          <Pressable
            accessibilityRole="link"
            onPress={() =>
              onEvidencePress?.({
                subjectType: 'RANK',
                subjectId: null,
                title: '순위',
                result: null,
              })
            }
            hitSlop={spacing[8]}
          >
            <LinkLabel label="공고문에서 확인하기" style={styles.link} />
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
    borderRadius: radius[12],
    backgroundColor: colors.bgSubtle,
  },
  // 배지와 같은 칸이라 굵기·색을 맞춘다(-849).
  value: {
    ...textStyles.body14Bold,
    color: colors.textPrimary,
  },
  link: {
    ...textStyles.caption12Bold,
    color: colors.textAccent,
  },
});

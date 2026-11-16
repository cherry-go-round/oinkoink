import { StyleSheet, Text, View } from 'react-native';

import { Badge } from '@/components/Badge';
import type { EvidenceTarget } from '@/features/evidence/types';
import { colors } from '@/theme/colors';
import { fineSpacing, radius, spacing } from '@/theme/spacing';
import { textStyles } from '@/theme/typography';

import {
  getConditionBadge,
  getConditionName,
  getEligibilityStepCopy,
  hasInputQuestions,
  isDirectCheckCondition,
} from '../../labels';
import type { ConditionsResponse, EligibilityCondition, TrackResult } from '../../types';
import { InputButton } from '../InputButton';
import { JourneyStep } from '../journey/JourneyStep';
import { ConditionDetails, DetailLine } from './ConditionDetails';
import { ConditionRow } from './ConditionRow';
import { DirectCheckList } from './DirectCheckList';

interface EligibilityStepProps {
  trackResult: TrackResult;
  conditions: ConditionsResponse;
  /** 다음 단계가 있으면 false. 세로선을 이어 그린다 */
  isLast?: boolean;
  onInputPress: (condition: EligibilityCondition) => void;
  /** 「공고문에서 확인하기 ›」. 공고문 파일이 없는 공고는 넘기지 않아 링크를 그리지 않는다(-813) */
  onEvidencePress?: (target: EvidenceTarget) => void;
  /** 직접 확인 줄 「해당 없음」 체크·체크 풀기(-485) */
  onDirectCheckChange: (condition: EligibilityCondition, checked: boolean) => void;
  onNoticeOpen: () => void;
}

// 할 일 먼저, 그다음 막힌 조건. 충족한 조건은 맨 아래 한 줄로 접는다.
// 「해당 없음」(NOT_APPLICABLE)은 이 유형에 적용되지 않는 조건이라 그리지 않는다(-850).
// 신청에 지장이 없다는 점에서 충족과 같은데 충족만 접혀 있어 둘의 처리가 어긋나 있었다.
const ROW_ORDER: EligibilityCondition['result'][] = ['NEEDS_REVIEW', 'NEEDS_INPUT', 'NOT_MET'];

/**
 * 선정 과정 1단계 신청 자격(Figma `760:1116`·`760:1597`·`784:1166`).
 * 공통 조건만 보여 주고, 순위 조건은 2단계(-202)가 보여 준다.
 * 직접 확인 조건은 범위와 상관없이 일반 조건 아래 따로 모은다.
 */
export function EligibilityStep({
  trackResult,
  conditions,
  isLast = false,
  onInputPress,
  onEvidencePress,
  onDirectCheckChange,
  onNoticeOpen,
}: EligibilityStepProps) {
  const directChecks = conditions.conditions.filter(isDirectCheckCondition);
  const commonConditions = conditions.conditions.filter(
    (condition) => condition.scope.kind === 'COMMON' && !isDirectCheckCondition(condition),
  );
  const copy = getEligibilityStepCopy(trackResult, [...commonConditions, ...directChecks]);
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
      <View style={styles.body}>
        {commonConditions.length > 0 ? (
          <View style={styles.list}>
            {listedConditions.map((condition) =>
              hasInputQuestions(condition.linkAction) ? (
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
                  trailing={<Badge {...getConditionBadge(condition)} />}
                  details={
                    <ConditionDetails condition={condition} onEvidencePress={onEvidencePress} />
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
        ) : directChecks.length === 0 ? (
          <Text style={styles.empty}>이 유형에서 확인한 공통 조건이 없어요.</Text>
        ) : null}
        {directChecks.length > 0 ? (
          <DirectCheckList
            conditions={directChecks}
            onCheckChange={onDirectCheckChange}
            onEvidencePress={onEvidencePress}
            onNoticeOpen={onNoticeOpen}
          />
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
  metList: {
    gap: spacing[8],
  },
  empty: {
    ...textStyles.caption12Regular,
    color: colors.textMuted,
  },
});

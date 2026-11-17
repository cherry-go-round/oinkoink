import type { ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { Button } from '@/components/Button';
import type { EvidenceTarget } from '@/features/evidence/types';
import { colors } from '@/theme/colors';
import { fineSpacing, spacing } from '@/theme/spacing';
import { textStyles } from '@/theme/typography';

import { getPlainStepCopy, isDirectCheckCondition, STEP_NAMES } from '../labels';
import type {
  AssessmentTrack,
  ConditionsResponse,
  EligibilityCondition,
  PointsItem,
  RankingResponse,
  SelectionMethodTrack,
} from '../types';
import { EligibilityStep } from './eligibility/EligibilityStep';
import { PostApplyConditions } from './eligibility/PostApplyConditions';
import { JourneyStep } from './journey/JourneyStep';
import { PointsStep } from './ranking/PointsStep';
import { RankStep } from './ranking/RankStep';

interface JourneyAreaProps {
  track: AssessmentTrack;
  /** 보는 경로의 A3·A4와 공고의 A5(이 경로). 불러오는 중이거나 실패했으면 null */
  conditions: ConditionsResponse | null;
  /** A3 요청이 실패했으면 신청 자격 자리에 다시 시도를 보여 준다 */
  isConditionsFailed?: boolean;
  onConditionsRetryPress?: () => void;
  ranking: RankingResponse | null;
  /** A4 요청이 실패했으면 순위(없으면 가점) 자리에 다시 시도를 보여 준다 */
  isRankingFailed?: boolean;
  onRankingRetryPress?: () => void;
  method: SelectionMethodTrack | null;
  /** 해당 여부가 MATCH가 아닌 유형이면 신청 자격 자리에 대신 보여 줄 내용(-199) */
  identificationContent?: ReactNode;
  onConditionInputPress: (condition: EligibilityCondition) => void;
  onPointsInputPress: (item: PointsItem) => void;
  /** 「공고문에서 확인하기 ›」. 공고문 파일이 없는 공고는 넘기지 않아 링크를 그리지 않는다(-813) */
  onEvidencePress?: (target: EvidenceTarget) => void;
  /** 1단계 직접 확인 줄 「해당 없음」 체크·체크 풀기(-485) */
  onDirectCheckChange: (condition: EligibilityCondition, checked: boolean) => void;
  /** 근거가 없는 직접 확인 줄에서 공고 원문을 연다 */
  onNoticeOpen: () => void;
}

interface StepEntry {
  key: string;
  render: (number: number, isLast: boolean) => ReactNode;
}

/**
 * 선정 과정(Figma `760:1116` 판정 여정). 1단계 신청 자격 뒤에 공고의 선정 단계(A5 `stepCodes`)를 순서대로 붙인다.
 * 공고에 없는 단계는 만들지 않고, 앞 단계에서 막히면 뒤 단계는 이름만 흐리게 보여 준다.
 */
export function JourneyArea({
  track,
  conditions,
  isConditionsFailed = false,
  onConditionsRetryPress,
  ranking,
  isRankingFailed = false,
  onRankingRetryPress,
  method,
  identificationContent,
  onConditionInputPress,
  onPointsInputPress,
  onEvidencePress,
  onDirectCheckChange,
  onNoticeOpen,
}: JourneyAreaProps) {
  const commonConditions =
    conditions?.conditions.filter((condition) => condition.scope.kind === 'COMMON') ?? [];
  // 직접 확인 조건은 1단계 목록이 모아 보여 준다.
  const rankConditions =
    conditions?.conditions.filter(
      (condition) => condition.scope.kind === 'RANK' && !isDirectCheckCondition(condition),
    ) ?? [];
  // 1단계에서 막혔는지: 해당 유형이 아니거나, 공통 조건 미충족으로 신청 불가
  let isBlocked =
    track.idStatus !== 'MATCH' ||
    (track.result === 'INELIGIBLE' &&
      commonConditions.some((condition) => condition.result === 'NOT_MET'));

  const entries: StepEntry[] = [
    {
      key: 'eligibility',
      render: (number, isLast) =>
        identificationContent ? (
          <JourneyStep
            number={number}
            state={track.idStatus === 'NO_MATCH' ? 'fail' : 'need'}
            label="신청 자격"
            isLast={isLast}
          >
            {identificationContent}
          </JourneyStep>
        ) : conditions ? (
          <EligibilityStep
            trackResult={track.result}
            conditions={conditions}
            isLast={isLast}
            onInputPress={onConditionInputPress}
            onEvidencePress={onEvidencePress}
            onDirectCheckChange={onDirectCheckChange}
            onNoticeOpen={onNoticeOpen}
          />
        ) : isConditionsFailed ? (
          <JourneyStep number={number} state="off" label="신청 자격" isLast={isLast}>
            {/* TODO(S15P31A303-342): 판정 영역 실패 처리를 정하면 공통 오류 컴포넌트로 바꾼다. */}
            <View style={styles.retry}>
              <Text style={styles.retryMessage}>조건별 판정을 불러오지 못했어요.</Text>
              <Button label="다시 시도" size="small" onPress={onConditionsRetryPress} />
            </View>
          </JourneyStep>
        ) : null,
    },
  ];

  const steps = method?.stepCodes.filter((code) => code !== 'ELIGIBILITY') ?? [];
  const hasRankStep = steps.includes('RANK');
  // A4가 실패하면 순위 단계(없으면 가점 단계) 한 곳에만 다시 시도를 보여 준다.
  const rankingRetryCode = hasRankStep ? 'RANK' : 'POINTS';
  steps.forEach((code, index) => {
    const key = `${code}-${index}`;
    const blockedHere = isBlocked;
    if (!blockedHere && !ranking && isRankingFailed && code === rankingRetryCode) {
      entries.push({
        key,
        render: (number, isLast) => (
          <JourneyStep number={number} state="off" label={STEP_NAMES[code]} isLast={isLast}>
            {/* TODO(S15P31A303-342): 판정 영역 실패 처리를 정하면 공통 오류 컴포넌트로 바꾼다. */}
            <View style={styles.retry}>
              <Text style={styles.retryMessage}>순위·가점을 불러오지 못했어요.</Text>
              <Button label="다시 시도" size="small" onPress={onRankingRetryPress} />
            </View>
          </JourneyStep>
        ),
      });
      return;
    }
    if (blockedHere) {
      entries.push({
        key,
        render: (number, isLast) => (
          <JourneyStep number={number} state="off" label={STEP_NAMES[code]} isLast={isLast} />
        ),
      });
      return;
    }
    if (code === 'RANK') {
      // 추첨제·순위 단계 없음이면 순위 카드를 만들지 않는다.
      if (!ranking || ranking.rank.state === 'LOTTERY' || ranking.rank.state === 'NO_RANK_STEP') {
        return;
      }
      if (ranking.rank.state === 'NONE') {
        isBlocked = true;
      }
      entries.push({
        key,
        render: (number, isLast) => (
          <RankStep
            number={number}
            rank={ranking.rank}
            rankConditions={rankConditions}
            commonConditions={commonConditions}
            isLast={isLast}
            onInputPress={onConditionInputPress}
            onEvidencePress={onEvidencePress}
          />
        ),
      });
      return;
    }
    if (code === 'POINTS') {
      // 가점제가 없으면(points null) 가점 카드를 만들지 않는다.
      const points = ranking?.points;
      if (!points) {
        return;
      }
      entries.push({
        key,
        render: (number, isLast) => (
          <PointsStep
            number={number}
            points={points}
            hasRankStep={hasRankStep}
            isLast={isLast}
            onInputPress={onPointsInputPress}
            onEvidencePress={onEvidencePress}
          />
        ),
      });
      return;
    }
    const plain = method ? getPlainStepCopy(code, method) : null;
    entries.push({
      key,
      render: (number, isLast) => (
        <JourneyStep
          number={number}
          state="off"
          label={STEP_NAMES[code]}
          result={plain?.result}
          description={plain?.description ?? undefined}
          isLast={isLast}
        />
      ),
    });
  });

  return (
    <View style={styles.container}>
      <View style={styles.journey}>
        <View style={styles.heading}>
          <Text style={styles.sectionTitle}>선정 과정</Text>
          <Text style={styles.sectionDescription}>
            신청자를 뽑는 순서대로 내 결과를 보여 드려요.
          </Text>
        </View>
        <View>
          {entries.map((entry, index) => (
            <View key={entry.key}>{entry.render(index + 1, index === entries.length - 1)}</View>
          ))}
        </View>
      </View>
      {conditions ? <PostApplyConditions conditions={conditions.postApplyConditions} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: spacing[40],
  },
  journey: {
    gap: spacing[16],
  },
  heading: {
    gap: fineSpacing[2],
  },
  sectionTitle: {
    ...textStyles.title18Bold,
    color: colors.textPrimary,
  },
  sectionDescription: {
    ...textStyles.caption12Regular,
    color: colors.textSecondary,
  },
  retry: {
    alignItems: 'flex-start',
    gap: spacing[8],
  },
  retryMessage: {
    ...textStyles.body14Regular,
    color: colors.textSecondary,
  },
});

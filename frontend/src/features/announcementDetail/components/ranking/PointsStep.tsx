import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Badge } from '@/components/Badge';
import type { EvidenceTarget } from '@/features/evidence/types';
import { colors } from '@/theme/colors';
import { fineSpacing, radius, spacing } from '@/theme/spacing';
import { textStyles } from '@/theme/typography';

import {
  getMissingFieldsPhrase,
  getPointsCopy,
  getPointsItemValue,
  hasInputQuestions,
} from '../../labels';
import type { PointsItem, RankingResponse } from '../../types';
import { DetailLine } from '../eligibility/ConditionDetails';
import { ConditionRow } from '../eligibility/ConditionRow';
import { InputButton } from '../InputButton';
import { JourneyStep } from '../journey/JourneyStep';
import { ScoreGauge } from '../journey/ScoreGauge';

interface PointsStepProps {
  number: number;
  points: NonNullable<RankingResponse['points']>;
  /** 순위 단계가 앞에 있는지. 설명 문장이 달라진다 */
  hasRankStep: boolean;
  isLast: boolean;
  onInputPress: (item: PointsItem) => void;
  onEvidencePress: (target: EvidenceTarget) => void;
}

/** 선정 과정 가점 단계(Figma `760:1116` 3단계, `792:1195` D·F·I). 점수는 엔진 값을 그대로 쓴다. */
export function PointsStep({
  number,
  points,
  hasRankStep,
  isLast,
  onInputPress,
  onEvidencePress,
}: PointsStepProps) {
  const copy = getPointsCopy(points);

  return (
    <JourneyStep
      number={number}
      state={copy.state}
      label="가점"
      result={
        <>
          {copy.result}
          {copy.maxText ? <Text style={styles.maxText}>{copy.maxText}</Text> : null}
        </>
      }
      description={
        hasRankStep ? '같은 순위에서는 가점이 높은 순서로 뽑아요.' : '가점이 높은 순서로 뽑아요.'
      }
      isLast={isLast}
    >
      <View style={styles.body}>
        {copy.gauge ? <ScoreGauge {...copy.gauge} /> : null}
        <View style={styles.list}>
          {points.items.map((item) => (
            <PointsItemRow
              key={item.itemId}
              item={item}
              onInputPress={() => onInputPress(item)}
              onEvidencePress={onEvidencePress}
            />
          ))}
        </View>
      </View>
    </JourneyStep>
  );
}

function PointsItemRow({
  item,
  onInputPress,
  onEvidencePress,
}: {
  item: PointsItem;
  onInputPress: () => void;
  onEvidencePress: (target: EvidenceTarget) => void;
}) {
  if (item.state === 'UNDETERMINED' && hasInputQuestions(item.linkAction)) {
    return (
      <ConditionRow
        name={item.title}
        trailing={<InputButton onPress={onInputPress} />}
        onPress={onInputPress}
      />
    );
  }
  return (
    <ConditionRow
      name={item.title}
      trailing={
        item.state === 'UNDETERMINED' ? (
          <Badge label="확인 필요" tone="info" />
        ) : (
          <Text style={styles.value}>{getPointsItemValue(item)}</Text>
        )
      }
      details={
        <View style={styles.details}>
          {item.state === 'UNDETERMINED' ? (
            <Text style={styles.reason}>
              {item.missingFields.length > 0
                ? `${getMissingFieldsPhrase(item.missingFields)} 점수를 알 수 있어요.`
                : '공고문에서 배점을 확인해 주세요.'}
            </Text>
          ) : null}
          {item.proofDocumentNames.length > 0 ? (
            <DetailLine label="증빙 서류" value={item.proofDocumentNames.join(', ')} />
          ) : null}
          {item.evidenceCount > 0 ? (
            <Pressable
              accessibilityRole="link"
              onPress={() =>
                onEvidencePress({
                  subjectType: 'POINTS_ITEM',
                  subjectId: item.itemId,
                  title: item.title,
                  result: null,
                })
              }
              hitSlop={spacing[8]}
            >
              <Text style={styles.link}>공고문에서 보기 ›</Text>
            </Pressable>
          ) : null}
        </View>
      }
    />
  );
}

const styles = StyleSheet.create({
  maxText: {
    ...textStyles.caption12Regular,
    color: colors.textMuted,
  },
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
  details: {
    gap: spacing[8],
  },
  reason: {
    ...textStyles.caption12Regular,
    color: colors.textSecondary,
  },
  link: {
    ...textStyles.caption12Bold,
    color: colors.textAccent,
  },
});

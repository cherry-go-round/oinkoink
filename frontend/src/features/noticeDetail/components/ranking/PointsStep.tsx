import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Badge } from '@/components/Badge';
import { LinkLabel } from '@/components/LinkLabel';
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
import { createPointsRows, type PointsRow } from '../../pointsDisplay';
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
  /** 「공고문에서 확인하기 ›」. 공고문 파일이 없는 공고는 넘기지 않아 링크를 그리지 않는다(-813) */
  onEvidencePress?: (target: EvidenceTarget) => void;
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
          {createPointsRows(points.items).map((row) => (
            <PointsRowView
              key={row.key}
              row={row}
              onInputPress={onInputPress}
              onEvidencePress={onEvidencePress}
            />
          ))}
        </View>
      </View>
    </JourneyStep>
  );
}

const INITIAL_DOCUMENT_COUNT = 3;

function PointsRowView({
  row,
  onInputPress,
  onEvidencePress,
}: {
  row: PointsRow;
  onInputPress: (item: PointsItem) => void;
  /** 「공고문에서 확인하기 ›」. 공고문 파일이 없는 공고는 넘기지 않아 링크를 그리지 않는다(-813) */
  onEvidencePress?: (target: EvidenceTarget) => void;
}) {
  const { leadItem: item } = row;
  const caption = row.isExclusive ? '하나만 인정' : undefined;
  const summary =
    row.chips.length > 0 ? (
      <View style={styles.chips}>
        {row.chips.map((chip) => (
          <Text key={chip.key} style={[styles.chip, chip.isActive && styles.activeChip]}>
            {chip.text}
          </Text>
        ))}
      </View>
    ) : null;

  if (item.state === 'UNDETERMINED' && hasInputQuestions(item.linkAction)) {
    return (
      <ConditionRow
        name={row.name}
        caption={caption}
        trailing={<InputButton onPress={() => onInputPress(item)} />}
        summary={summary}
        onPress={() => onInputPress(item)}
      />
    );
  }
  return (
    <ConditionRow
      name={row.name}
      caption={caption}
      trailing={
        item.state === 'UNDETERMINED' ? (
          <Badge label="확인 필요" tone="info" />
        ) : (
          <Text style={styles.value}>{getPointsItemValue(item)}</Text>
        )
      }
      summary={summary}
      details={
        <View style={styles.details}>
          {item.state === 'UNDETERMINED' ? (
            <Text style={styles.reason}>{getUndeterminedReason(row)}</Text>
          ) : null}
          <ProofDocuments names={row.proofDocumentNames} />
          {item.evidenceCount > 0 && onEvidencePress ? (
            <Pressable
              accessibilityRole="link"
              onPress={() =>
                onEvidencePress?.({
                  subjectType: 'POINTS_ITEM',
                  subjectId: item.itemId,
                  title: row.name,
                  result: null,
                })
              }
              hitSlop={spacing[8]}
            >
              <LinkLabel label="공고문에서 확인하기" style={styles.link} />
            </Pressable>
          ) : null}
        </View>
      }
    />
  );
}

function getUndeterminedReason({ leadItem, chips }: PointsRow): string {
  if (leadItem.missingFields.length > 0) {
    return `${getMissingFieldsPhrase(leadItem.missingFields)} 점수를 알 수 있어요.`;
  }
  return chips.length > 0
    ? '해당하는지 공고문에서 확인해 주세요.'
    : '공고문에서 배점을 확인해 주세요.';
}

function ProofDocuments({ names }: { names: string[] }) {
  const [isAllVisible, setIsAllVisible] = useState(false);
  if (names.length === 0) {
    return null;
  }
  const visibleNames = isAllVisible ? names : names.slice(0, INITIAL_DOCUMENT_COUNT);
  const hiddenCount = names.length - visibleNames.length;
  return (
    <>
      <DetailLine label="증빙 서류" value={visibleNames.join(', ')} />
      {hiddenCount > 0 ? (
        <Pressable
          accessibilityRole="button"
          onPress={() => setIsAllVisible(true)}
          hitSlop={spacing[8]}
        >
          <Text style={styles.more}>서류 {hiddenCount}개 더 보기</Text>
        </Pressable>
      ) : null}
    </>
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
    borderRadius: radius[12],
    backgroundColor: colors.bgSubtle,
  },
  value: {
    ...textStyles.caption12Regular,
    color: colors.textSecondary,
  },
  chips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: fineSpacing[6],
  },
  chip: {
    ...textStyles.caption12Regular,
    paddingVertical: fineSpacing[2],
    paddingHorizontal: fineSpacing[6],
    borderRadius: radius[2],
    overflow: 'hidden',
    color: colors.textSecondary,
    backgroundColor: colors.surface,
  },
  activeChip: {
    ...textStyles.caption12Bold,
    color: colors.textAccent,
    backgroundColor: colors.bgInfo,
  },
  more: {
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

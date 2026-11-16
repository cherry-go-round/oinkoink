import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Badge } from '@/components/Badge';
import { LinkLabel } from '@/components/LinkLabel';
import type { EvidenceTarget } from '@/features/evidence/types';
import { colors } from '@/theme/colors';
import { fineSpacing, radius, sizes, spacing } from '@/theme/spacing';
import { textStyles } from '@/theme/typography';

import {
  getMissingFieldsPhrase,
  getPointsCopy,
  getPointsItemValue,
  hasInputQuestions,
} from '../../labels';
import { createPointsRows, type PointsRow } from '../../pointsDisplay';
import type { PointsItem, RankingResponse } from '../../types';
import { ConditionRow } from '../eligibility/ConditionRow';
import { InputButton } from '../InputButton';
import { JourneyStep } from '../journey/JourneyStep';
import { ScoreGauge } from '../journey/ScoreGauge';
import { PointsTierTable } from './PointsTierTable';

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
  // 「하나만 인정」은 묶음 줄임을, 내 구간은 왜 이 점수인지를 알려 준다. 둘 다 있으면 한 줄에 붙인다.
  const caption =
    [row.isExclusive ? '하나만 인정' : null, row.activeTierLabel].filter(Boolean).join(' · ') ||
    undefined;

  // [입력하기] 줄은 펼치지 않는다(Figma `2931:417`). 배점은 입력한 뒤 그 줄을 펼쳐 본다.
  if (item.state === 'UNDETERMINED' && hasInputQuestions(item.linkAction)) {
    return (
      <ConditionRow
        name={row.name}
        caption={caption}
        trailing={<InputButton onPress={() => onInputPress(item)} />}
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
      details={
        <View style={styles.details}>
          <PointsTierTable tiers={row.tiers} />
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

function getUndeterminedReason({ leadItem, tiers }: PointsRow): string {
  if (leadItem.missingFields.length > 0) {
    return `${getMissingFieldsPhrase(leadItem.missingFields)} 점수를 알 수 있어요.`;
  }
  return tiers.length > 0
    ? '해당하는지 공고문에서 확인해 주세요.'
    : '공고문에서 배점을 확인해 주세요.';
}

/**
 * 이 점수를 무엇으로 확인하는지(Figma `2957:500`). 배점 표와 같은 흰 상자에 서류를 한 줄씩 둔다.
 * 내는 자리는 서류 체크리스트라 여기서는 체크하지 않고 이름만 보여 준다.
 */
function ProofDocuments({ names }: { names: string[] }) {
  const [isAllVisible, setIsAllVisible] = useState(false);
  if (names.length === 0) {
    return null;
  }
  const visibleNames = isAllVisible ? names : names.slice(0, INITIAL_DOCUMENT_COUNT);
  const hiddenCount = names.length - visibleNames.length;
  return (
    <View style={styles.proof}>
      <Text style={styles.proofLabel}>증빙 서류</Text>
      <View style={styles.proofBox}>
        {visibleNames.map((name) => (
          <View key={name} style={styles.proofRow}>
            <View style={styles.proofDot} />
            <Text style={styles.proofName}>{name}</Text>
          </View>
        ))}
        {hiddenCount > 0 ? (
          <Pressable
            accessibilityRole="button"
            onPress={() => setIsAllVisible(true)}
            style={styles.proofRow}
          >
            <Text style={styles.more}>서류 {hiddenCount}개 더 보기</Text>
          </Pressable>
        ) : null}
      </View>
    </View>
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
  // 배지와 같은 칸이라 굵기·색을 맞춘다. 혼자 가늘고 흐리면 줄마다 오른쪽 무게가 들쭉날쭉하다.
  // 배지는 알약 바탕이 있어 더 커 보이는데, 글자 크기를 키우면 항목 이름과 같아져 위계가 무너진다.
  // 그래서 크기는 12로 두고 색만 한 단계 올렸다(-849).
  value: {
    ...textStyles.body14Bold,
    color: colors.textPrimary,
  },
  // 증빙 서류 구역(Figma `2957:500`). 배점 표와 같은 흰 상자이고, 표와는 14 띄운다.
  proof: {
    gap: spacing[8],
  },
  proofLabel: {
    ...textStyles.caption12Medium,
    color: colors.textMuted,
  },
  proofBox: {
    borderRadius: radius[8],
    backgroundColor: colors.surface,
    overflow: 'hidden',
  },
  proofRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[8],
    paddingVertical: fineSpacing[9],
    paddingHorizontal: spacing[12],
  },
  proofDot: {
    width: sizes.proofDot,
    height: sizes.proofDot,
    borderRadius: radius.full,
    backgroundColor: colors.textMuted,
  },
  proofName: {
    ...textStyles.caption12Medium,
    flex: 1,
    color: colors.textPrimary,
  },
  more: {
    ...textStyles.caption12Medium,
    color: colors.textSecondary,
  },
  // 배점 표와 증빙 서류가 붙어 보여 8에서 14로 벌렸다(Figma `2957:500`, -849).
  details: {
    gap: fineSpacing[14],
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

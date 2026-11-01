import type { ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { colors } from '@/theme/colors';
import { fineSpacing, radius, spacing } from '@/theme/spacing';
import { textStyles } from '@/theme/typography';

import { getTrackSummary } from '../labels';
import type { AnalysisTrack, RankSummary } from '../types';

interface JourneyAreaPlaceholderProps {
  track: AnalysisTrack;
  /** 해당 여부가 MATCH가 아닌 유형이면 신청 자격 자리에 대신 보여 줄 내용(-199) */
  identificationContent?: ReactNode;
}

/**
 * 선정 과정 영역 자리. 보는 경로가 바뀌면 이 영역의 값도 바뀐다.
 * TODO(S15P31A303-200): 1단계 신청 자격(조건 줄)으로 바꾼다.
 * TODO(S15P31A303-202): 2~4단계 순위·가점·추첨과 선정 방식으로 바꾼다.
 */
export function JourneyAreaPlaceholder({
  track,
  identificationContent,
}: JourneyAreaPlaceholderProps) {
  return (
    <View style={styles.container}>
      <View style={styles.heading}>
        <Text style={styles.sectionTitle}>선정 과정</Text>
        <Text style={styles.sectionDescription}>신청자를 뽑는 순서대로 내 결과를 보여 드려요.</Text>
      </View>
      {identificationContent ?? (
        <>
          <View style={styles.slot}>
            <Text style={styles.slotLabel}>신청 자격 · -200</Text>
            <Text style={styles.slotValue}>{getTrackSummary(track)}</Text>
            <Text style={styles.slotNote}>{`판정 기록 ${track.evaluationId}`}</Text>
          </View>
          <View style={styles.slot}>
            <Text style={styles.slotLabel}>순위·가점·추첨 · -202</Text>
            <Text style={styles.slotValue}>{getRankLabel(track.rank)}</Text>
          </View>
        </>
      )}
    </View>
  );
}

function getRankLabel(rank: RankSummary): string {
  switch (rank.state) {
    case 'RANKED':
      return `예상 ${rank.value}순위`;
    case 'UNDETERMINED':
      return '순위를 아직 몰라요';
    case 'NONE':
      return '해당하는 순위가 없어요';
    case 'LOTTERY':
      return '추첨으로 뽑아요';
    case 'NO_RANK_STEP':
      return '순위 없이 뽑아요';
  }
}

const styles = StyleSheet.create({
  container: {
    gap: spacing[12],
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
  slot: {
    gap: fineSpacing[2],
    padding: spacing[16],
    borderRadius: radius[14],
    backgroundColor: colors.bgSubtle,
  },
  slotLabel: {
    ...textStyles.caption12Medium,
    color: colors.textMuted,
  },
  slotValue: {
    ...textStyles.body16Bold,
    color: colors.textPrimary,
  },
  slotNote: {
    ...textStyles.caption11Medium,
    color: colors.textMuted,
  },
});

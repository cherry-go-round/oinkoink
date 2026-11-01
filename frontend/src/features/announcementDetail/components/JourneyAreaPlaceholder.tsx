import type { ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { colors } from '@/theme/colors';
import { fineSpacing, radius, spacing } from '@/theme/spacing';
import { textStyles } from '@/theme/typography';

import type {
  AnalysisTrack,
  ConditionsResponse,
  EligibilityCondition,
  RankSummary,
} from '../types';
import { EligibilityStep } from './eligibility/EligibilityStep';
import { PostApplyConditions } from './eligibility/PostApplyConditions';
import { JourneyStep } from './journey/JourneyStep';

interface JourneyAreaPlaceholderProps {
  track: AnalysisTrack;
  /** 보는 경로의 A3 조건별 판정. 불러오는 중이면 null */
  conditions: ConditionsResponse | null;
  /** 해당 여부가 MATCH가 아닌 유형이면 신청 자격 자리에 대신 보여 줄 내용(-199) */
  identificationContent?: ReactNode;
  onInputPress: (condition: EligibilityCondition) => void;
  onNoticeOpenPress: () => void;
}

/**
 * 선정 과정 영역. 1단계 신청 자격과 계약까지 지켜야 할 조건을 보여 준다.
 * TODO(S15P31A303-202): 2~4단계 순위·가점·추첨과 선정 방식으로 바꾼다.
 */
export function JourneyAreaPlaceholder({
  track,
  conditions,
  identificationContent,
  onInputPress,
  onNoticeOpenPress,
}: JourneyAreaPlaceholderProps) {
  return (
    <View style={styles.container}>
      <View style={styles.journey}>
        <View style={styles.heading}>
          <Text style={styles.sectionTitle}>선정 과정</Text>
          <Text style={styles.sectionDescription}>
            신청자를 뽑는 순서대로 내 결과를 보여 드려요.
          </Text>
        </View>
        {identificationContent ? (
          <JourneyStep
            number={1}
            state={track.idStatus === 'NO_MATCH' ? 'fail' : 'need'}
            label="신청 자격"
          >
            {identificationContent}
          </JourneyStep>
        ) : conditions ? (
          <EligibilityStep
            trackResult={track.result}
            conditions={conditions}
            onInputPress={onInputPress}
            onNoticeOpenPress={onNoticeOpenPress}
          />
        ) : null}
        <View style={styles.slot}>
          <Text style={styles.slotLabel}>순위·가점·추첨 · -202</Text>
          <Text style={styles.slotValue}>{getRankLabel(track.rank)}</Text>
        </View>
      </View>
      {conditions ? <PostApplyConditions conditions={conditions.postApplyConditions} /> : null}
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
});

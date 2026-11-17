import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Badge } from '@/components/Badge';
import { LinkLabel } from '@/components/LinkLabel';
import { colors } from '@/theme/colors';
import type { EvidenceTarget } from '@/features/evidence/types';
import { fineSpacing, radius, sizes, spacing } from '@/theme/spacing';
import { textStyles } from '@/theme/typography';

import {
  CONDITION_BADGES,
  getComparisonText,
  getConditionName,
  getTrackName,
  hasInputQuestions,
} from '../labels';
import { InputButton } from './InputButton';
import type { AssessmentTrack } from '../types';

interface TrackIdentificationBlockProps {
  track: AssessmentTrack;
  onInputPress: () => void;
  /** 「공고문에서 확인하기 ›」. 공고문 파일이 없는 공고는 넘기지 않아 링크를 그리지 않는다(-813) */
  onEvidencePress?: (target: EvidenceTarget) => void;
}

/**
 * 해당 여부가 MATCH가 아닌 유형의 신청 자격 자리(Figma `795:1224`·`795:1646`·`760:1597`).
 * 공고 확인 필요는 질문 없이 공고문으로, 정보 부족은 입력으로, 해당 아님은 걸린 조건을 보여 준다.
 * MATCH 유형은 null을 돌려주고, 조건별 판정은 -200이 그린다.
 */
export function TrackIdentificationBlock({
  track,
  onInputPress,
  onEvidencePress,
}: TrackIdentificationBlockProps) {
  switch (track.idStatus) {
    case 'NEED_NOTICE_CHECK':
      return (
        <View style={styles.container}>
          <Text style={styles.result}>공고문 확인이 필요해요</Text>
          {/* 명세 A1·A2: 사유 칸이 없어 FE 고정 문구를 쓴다. */}
          <Text style={styles.description}>
            {'공고에서 이 유형의 조건이 분명하지 않아요.\n공고문을 직접 확인해 주세요.'}
          </Text>
          {onEvidencePress ? (
            <Pressable
              accessibilityRole="link"
              // 신청 구분 근거는 공고 근거(A8)다.
              onPress={() =>
                onEvidencePress({
                  subjectType: 'TRACK',
                  subjectId: track.trackId,
                  title: getTrackName(track),
                  result: 'NEEDS_REVIEW',
                })
              }
              hitSlop={spacing[8]}
            >
              <LinkLabel label="공고문에서 확인하기" style={styles.link} />
            </Pressable>
          ) : null}
          <Text style={styles.locked}>확인 전에는 순위와 가점을 계산하지 않아요.</Text>
        </View>
      );
    case 'NEED_USER_INFO':
      return (
        <View style={styles.container}>
          <Text style={styles.result}>이 유형에 해당하는지 아직 몰라요</Text>
          <View style={styles.list}>
            <Text style={styles.rowName}>유형 확인에 필요한 정보</Text>
            {hasInputQuestions(track.trackResult.linkAction) ? (
              <InputButton onPress={onInputPress} />
            ) : (
              <Badge label={CONDITION_BADGES.NEEDS_INPUT.label} tone="info" />
            )}
          </View>
          <Text style={styles.locked}>유형을 확인해야 순위와 가점을 볼 수 있어요.</Text>
        </View>
      );
    case 'NO_MATCH':
      return (
        <View style={styles.container}>
          <Text style={[styles.result, styles.errorResult]}>이 유형으로는 신청할 수 없어요</Text>
          <View style={styles.list}>
            {track.trackResult.blockingConditions.map((condition) => {
              const comparison = getComparisonText(condition.comparison, condition.sourceLabel);
              return (
                <View key={condition.conditionId} style={styles.blocking}>
                  <Text style={styles.rowName}>{getConditionName(condition)}</Text>
                  <ComparisonLine label="공고 기준" value={comparison.noticeText} />
                  {comparison.userText ? (
                    <ComparisonLine label="내 정보" value={comparison.userText} />
                  ) : null}
                </View>
              );
            })}
          </View>
          <Text style={styles.locked}>
            {
              "자격을 충족해야 순위와 가점을 확인할 수 있어요. 다른 유형은 위 '변경'에서 볼 수 있어요."
            }
          </Text>
        </View>
      );
    case 'MATCH':
      return null;
  }
}

function ComparisonLine({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.comparisonLine}>
      <Text style={styles.comparisonLabel}>{label}</Text>
      <Text style={styles.comparisonValue}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: spacing[8],
  },
  result: {
    ...textStyles.title18Bold,
    color: colors.textPrimary,
  },
  errorResult: {
    color: colors.statusError,
  },
  description: {
    ...textStyles.caption12Regular,
    color: colors.textSecondary,
  },
  link: {
    ...textStyles.caption12Bold,
    color: colors.textAccent,
  },
  list: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing[8],
    paddingVertical: spacing[12],
    paddingHorizontal: fineSpacing[14],
    borderRadius: radius[12],
    backgroundColor: colors.bgSubtle,
  },
  blocking: {
    width: '100%',
    gap: fineSpacing[6],
  },
  rowName: {
    ...textStyles.body14Medium,
    color: colors.textPrimary,
  },
  comparisonLine: {
    flexDirection: 'row',
    gap: spacing[12],
  },
  comparisonLabel: {
    ...textStyles.caption12Regular,
    width: sizes.comparisonLabelWidth,
    color: colors.textMuted,
  },
  comparisonValue: {
    ...textStyles.caption12Regular,
    flex: 1,
    color: colors.textPrimary,
  },
  locked: {
    ...textStyles.caption12Regular,
    color: colors.textMuted,
  },
});

import { Pressable, StyleSheet, Text, View } from 'react-native';

import { colors } from '@/theme/colors';
import { LinkLabel } from '@/components/LinkLabel';
import type { EvidenceTarget } from '@/features/evidence/types';
import { sizes, spacing } from '@/theme/spacing';
import { textStyles } from '@/theme/typography';

import {
  getComparisonPartLine,
  getComparisonText,
  getConditionName,
  getConditionReason,
  getDisplayComparison,
  isDirectCheckCondition,
} from '../../labels';
import type { EligibilityCondition } from '../../types';

interface ConditionDetailsProps {
  condition: EligibilityCondition;
  /** 「공고문에서 확인하기 ›」. 공고문 파일이 없는 공고는 넘기지 않아 링크를 그리지 않는다(-813) */
  onEvidencePress?: (target: EvidenceTarget) => void;
}

/** 조건 줄을 펼쳤을 때: 공고 기준·내 정보·차이·사유 한 줄·공고문에서 확인하기(공고문을 바로 연다). */
export function ConditionDetails({ condition, onEvidencePress }: ConditionDetailsProps) {
  const comparison = getComparisonText(getDisplayComparison(condition), condition.sourceLabel);
  const isDirectCheck = isDirectCheckCondition(condition);
  const parts = isDirectCheck ? [] : condition.parts;
  const reason = getConditionReason(condition);

  return (
    <View style={styles.container}>
      {parts.length > 0 ? (
        // 소득·자산처럼 비교를 여러 개 묶은 규칙은 비교마다 한 줄씩 보여 준다.
        parts.map((part) => {
          const line = getComparisonPartLine(part, condition.sourceLabel);
          return <DetailLine key={part.field} label={line.label} value={line.value} />;
        })
      ) : (
        <>
          <DetailLine label="공고 기준" value={comparison.noticeText} />
          {comparison.userText ? <DetailLine label="내 정보" value={comparison.userText} /> : null}
          {condition.result === 'NOT_MET' && comparison.gapText ? (
            <DetailLine label="차이" value={comparison.gapText} />
          ) : null}
        </>
      )}
      {reason ? <Text style={styles.reason}>{reason}</Text> : null}
      {condition.evidenceCount > 0 && onEvidencePress ? (
        <Pressable
          accessibilityRole="link"
          onPress={() =>
            onEvidencePress?.({
              subjectType: 'CONDITION',
              subjectId: condition.conditionId,
              title: getConditionName(condition),
              // 직접 확인 조건은 판정 대상이 아니라 근거 시트에도 결과 배지를 달지 않는다.
              result: isDirectCheck ? null : condition.result,
            })
          }
          hitSlop={spacing[8]}
        >
          <LinkLabel label="공고문에서 확인하기" style={styles.link} />
        </Pressable>
      ) : null}
    </View>
  );
}

export function DetailLine({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.line}>
      <Text style={styles.label}>{label}</Text>
      <Text style={styles.value}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: spacing[8],
  },
  line: {
    flexDirection: 'row',
    gap: spacing[12],
  },
  label: {
    ...textStyles.caption12Regular,
    width: sizes.comparisonLabelWidth,
    color: colors.textMuted,
  },
  value: {
    ...textStyles.caption12Regular,
    flex: 1,
    color: colors.textPrimary,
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

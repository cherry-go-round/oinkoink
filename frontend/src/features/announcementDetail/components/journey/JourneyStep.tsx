import { Image } from 'expo-image';
import type { ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { colors } from '@/theme/colors';
import { fineSpacing, radius, sizes, spacing } from '@/theme/spacing';
import { textStyles } from '@/theme/typography';

import type { StepState } from '../../labels';

interface JourneyStepProps {
  number: number;
  /** done: 할 일 없음(남색 ✓), need: 할 일 있음(연파랑 숫자), fail: 탈락(빨강 ✕), off: 내 정보와 무관(회색 숫자) */
  state: StepState;
  label: string;
  result?: ReactNode;
  isResultError?: boolean;
  description?: string;
  /** 마지막 단계면 아래 세로선을 그리지 않는다 */
  isLast?: boolean;
  children?: ReactNode;
}

const DOT_COLORS: Record<StepState, { background: string; text: string }> = {
  done: { background: colors.textAccent, text: colors.textInverse },
  need: { background: colors.stepNeed, text: colors.textAccent },
  fail: { background: colors.statusError, text: colors.textInverse },
  off: { background: colors.divider, text: colors.textMuted },
};

/** 선정 과정의 한 단계(Figma `760:1116` 판정 여정). 점·세로선·이름·결과·설명·목록. */
export function JourneyStep({
  number,
  state,
  label,
  result,
  isResultError = false,
  description,
  isLast = false,
  children,
}: JourneyStepProps) {
  const dotColors = DOT_COLORS[state];

  return (
    <View style={styles.container}>
      <View style={styles.rail}>
        <View style={[styles.dot, { backgroundColor: dotColors.background }]}>
          {state === 'done' ? (
            <Image source={require('@/assets/icons/step-check.svg')} style={styles.dotIcon} />
          ) : state === 'fail' ? (
            <Image source={require('@/assets/icons/step-fail.svg')} style={styles.dotIcon} />
          ) : (
            <Text style={[styles.dotNumber, { color: dotColors.text }]}>{number}</Text>
          )}
        </View>
        {isLast ? null : <View style={styles.line} />}
      </View>
      <View style={[styles.content, !isLast && styles.contentGap]}>
        <Text style={styles.label}>{label}</Text>
        {result ? (
          <Text style={[styles.result, isResultError && styles.errorResult]}>{result}</Text>
        ) : null}
        {description ? <Text style={styles.description}>{description}</Text> : null}
        {children ? <View style={styles.body}>{children}</View> : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    gap: spacing[12],
  },
  rail: {
    alignItems: 'center',
    gap: spacing[4],
  },
  dot: {
    alignItems: 'center',
    justifyContent: 'center',
    width: sizes.stepDot,
    height: sizes.stepDot,
    borderRadius: radius.full,
  },
  dotIcon: {
    width: sizes.stepDotIcon,
    height: sizes.stepDotIcon,
  },
  dotNumber: {
    ...textStyles.caption11Bold,
  },
  line: {
    flex: 1,
    width: sizes.stepLine,
    borderRadius: radius.full,
    backgroundColor: colors.divider,
  },
  content: {
    flex: 1,
    gap: spacing[4],
  },
  contentGap: {
    paddingBottom: spacing[32],
  },
  label: {
    ...textStyles.caption12Medium,
    color: colors.textMuted,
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
  body: {
    marginTop: fineSpacing[10],
  },
});

import { useEffect, useState } from 'react';
import { Animated, Easing, StyleSheet, Text, View } from 'react-native';

import { useReduceMotion } from '@/hooks/useReduceMotion';
import { colors } from '@/theme/colors';
import { fineSpacing, radius, sizes, spacing } from '@/theme/spacing';
import { textStyles } from '@/theme/typography';
import {
  getStepIndex,
  STATUS_FLOWS,
  type HousingApplicationStatus,
  type StatusFlow,
} from '@/utils/statusFlow';

import { DOCUMENT_SUBMITTED_LABEL } from '../cardText';

// 단계를 올렸을 때 막대가 칸마다 채워지는 시간(Figma 홈 모션 ⑧).
const STEP_FILL_DURATION = 250;

interface StatusStepsProps {
  statusFlow: StatusFlow;
  status: HousingApplicationStatus;
  /** 단계가 올라가면 새로 닿은 칸을 왼쪽부터 하나씩 채운다. 홈 내 공고 카드만 켠다(-820) */
  isAnimated?: boolean;
  /** 움직여 채운 막대가 다 찼을 때. 홈은 계약 완료 칸이 찬 뒤 확인 팝업을 띄운다 */
  onFillEnd?: () => void;
  /** 「제출했어요」를 남긴 서류제출 대상이면 지금 칸 이름을 「서류 제출 완료」로 쓴다(-840) */
  isDocumentSubmitted?: boolean;
}

/**
 * 진행 막대. 지난 단계까지 짙게, 지금 단계 이름은 굵게. 목록 카드·홈 카드·상세가 같이 쓴다.
 * 상태 모름도 진행 중 기록은 신청은 한 것이라 첫 칸(신청 완료)까지 채운다(명세 B2 「상태 모름 · 진행 단계는 첫 칸」).
 */
export function StatusSteps(props: StatusStepsProps) {
  // 절차가 바뀌면 칸 수가 달라질 수 있어 채움 값을 새로 만든다.
  return <Steps key={props.statusFlow} {...props} />;
}

function Steps({
  statusFlow,
  status,
  isAnimated = false,
  onFillEnd,
  isDocumentSubmitted = false,
}: StatusStepsProps) {
  const steps = STATUS_FLOWS[statusFlow].steps;
  const currentStepIndex = getStepIndex(statusFlow, status);
  const stepFills = useStepFills(steps.length, currentStepIndex + 1, isAnimated, onFillEnd);
  return (
    <View style={styles.steps}>
      {steps.map((step, index) => {
        const isCurrent = index === currentStepIndex;
        const label =
          isCurrent && isDocumentSubmitted && status === 'DOCUMENT_TARGET'
            ? DOCUMENT_SUBMITTED_LABEL
            : step;
        return (
          <View key={step} style={styles.step}>
            <View style={styles.stepBar}>
              <Animated.View
                style={[styles.stepBarFill, { transform: [{ scaleX: stepFills[index] }] }]}
              />
            </View>
            <Text style={isCurrent ? styles.currentStepLabel : styles.stepLabel}>{label}</Text>
          </View>
        );
      })}
    </View>
  );
}

/**
 * 진행 막대 칸마다의 채움 값(0~1). 움직임을 켜면 단계가 올라갈 때 새로 닿은 칸을 왼쪽부터 하나씩 채운다.
 * 꺼져 있거나, 단계가 내려가거나, 「동작 줄이기」면 바로 맞춘다.
 */
function useStepFills(
  stepCount: number,
  reachedStepCount: number,
  isAnimated: boolean,
  onFillEnd: (() => void) | undefined,
) {
  const isReduceMotion = useReduceMotion();
  const [values] = useState(() =>
    Array.from(
      { length: stepCount },
      (_, index) => new Animated.Value(index < reachedStepCount ? 1 : 0),
    ),
  );
  const [filledCount, setFilledCount] = useState(reachedStepCount);
  // 움직이지 않을 때는 렌더 중에 바로 맞춘다.
  if (
    filledCount !== reachedStepCount &&
    (reachedStepCount < filledCount || isReduceMotion || !isAnimated)
  ) {
    setFilledCount(reachedStepCount);
  }

  useEffect(() => {
    if (reachedStepCount <= filledCount) {
      values.forEach((value, index) => value.setValue(index < reachedStepCount ? 1 : 0));
      return;
    }
    const animation = Animated.sequence(
      values.slice(filledCount, reachedStepCount).map((value) =>
        Animated.timing(value, {
          toValue: 1,
          duration: STEP_FILL_DURATION,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true,
        }),
      ),
    );
    animation.start(({ finished }) => {
      if (finished) {
        setFilledCount(reachedStepCount);
        onFillEnd?.();
      }
    });
    return () => animation.stop();
  }, [filledCount, onFillEnd, reachedStepCount, values]);

  return values;
}

const styles = StyleSheet.create({
  steps: {
    flexDirection: 'row',
    gap: spacing[4],
  },
  step: {
    flex: 1,
    gap: fineSpacing[6],
  },
  stepBar: {
    height: sizes.progressBarHeight,
    borderRadius: radius[2],
    overflow: 'hidden',
    backgroundColor: colors.border,
  },
  // 지난 단계·지금 단계는 남색(Figma 진행 단계 `982:1775`). 왼쪽 끝을 기준으로 늘려 왼쪽부터 찬다.
  stepBarFill: {
    ...StyleSheet.absoluteFill,
    transformOrigin: 'left',
    backgroundColor: colors.textAccent,
  },
  // -849에서 배지를 Caption/12로 올렸는데 이 라벨은 Badge가 아니라 안 따라왔다. 진행 단계를
  // 전하는 자리라 같이 올린다(-851).
  stepLabel: {
    ...textStyles.caption12Medium,
    textAlign: 'center',
    color: colors.textSecondary,
  },
  currentStepLabel: {
    ...textStyles.caption12Bold,
    textAlign: 'center',
    color: colors.textAccent,
  },
});

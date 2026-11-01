import { StyleSheet, Text, View } from 'react-native';

import { colors } from '@/theme/colors';
import { fineSpacing, spacing } from '@/theme/spacing';
import { textStyles } from '@/theme/typography';

import { getPlainStepCopy, STEP_NAMES } from '../../labels';
import type { SelectionMethodTrack, SelectionStepCode } from '../../types';
import { JourneyStep } from '../journey/JourneyStep';

interface SelectionMethodStepsProps {
  method: SelectionMethodTrack;
}

// 순위·가점은 사용자 판정이 없을 때 공고 기준 설명만 보여 준다.
const GENERAL_DESCRIPTIONS: Partial<Record<SelectionStepCode, string>> = {
  RANK: '1순위부터 먼저 뽑아요.',
  POINTS: '같은 순위라면 가점이 높은 순서로 뽑아요.',
};

/**
 * 판정이 없을 때(미지원·프로필 없음·비로그인)의 선정 방식(Figma `773:1103`). 회색 단계로 공고 순서를 보여 준다.
 * 1단계 신청 자격은 항상 맨 앞에 둔다.
 */
export function SelectionMethodSteps({ method }: SelectionMethodStepsProps) {
  const steps = method.stepCodes.filter((code) => code !== 'ELIGIBILITY');

  return (
    <View style={styles.container}>
      <View style={styles.heading}>
        <Text style={styles.title}>선정 방식</Text>
        <Text style={styles.description}>이 공고는 이 순서로 신청자를 뽑아요.</Text>
      </View>
      <View>
        <JourneyStep
          number={1}
          state="off"
          label="신청 자격"
          result="신청 자격 확인"
          description="공고의 자격 조건을 모두 갖춘 사람만 신청할 수 있어요."
          isLast={steps.length === 0}
        />
        {steps.map((code, index) => {
          const plain = getPlainStepCopy(code, method);
          const description = GENERAL_DESCRIPTIONS[code] ?? plain.description ?? undefined;
          return (
            <JourneyStep
              key={`${code}-${index}`}
              number={index + 2}
              state="off"
              label={STEP_NAMES[code]}
              result={code === 'RANK' || code === 'POINTS' ? STEP_NAMES[code] : plain.result}
              description={description}
              isLast={index === steps.length - 1}
            />
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: spacing[16],
  },
  heading: {
    gap: fineSpacing[2],
  },
  title: {
    ...textStyles.title18Bold,
    color: colors.textPrimary,
  },
  description: {
    ...textStyles.caption12Regular,
    color: colors.textSecondary,
  },
});

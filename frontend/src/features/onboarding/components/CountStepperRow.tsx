import { Pressable, StyleSheet, Text, View } from 'react-native';

import { colors } from '@/theme/colors';
import { radius, sizes, spacing } from '@/theme/spacing';
import { fontFamilies, textStyles } from '@/theme/typography';

interface CountStepperRowProps {
  label: string;
  value: number;
  min: number;
  max: number;
  onChange: (value: number) => void;
}

/** 관계 이름 + 인원 스테퍼 한 줄(Figma `ON 1-4-2` count row + Number Stepper `5:28`). */
export function CountStepperRow({ label, value, min, max, onChange }: CountStepperRowProps) {
  return (
    <View style={styles.container}>
      <Text style={styles.label}>{label}</Text>
      <View style={styles.stepper}>
        <StepButton
          symbol="−"
          accessibilityLabel={`${label} 한 명 빼기`}
          isDisabled={value <= min}
          onPress={() => onChange(value - 1)}
        />
        <Text style={styles.value}>{`${value}명`}</Text>
        <StepButton
          symbol="+"
          accessibilityLabel={`${label} 한 명 더하기`}
          isDisabled={value >= max}
          onPress={() => onChange(value + 1)}
        />
      </View>
    </View>
  );
}

interface StepButtonProps {
  symbol: string;
  accessibilityLabel: string;
  isDisabled: boolean;
  onPress: () => void;
}

function StepButton({ symbol, accessibilityLabel, isDisabled, onPress }: StepButtonProps) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ disabled: isDisabled }}
      disabled={isDisabled}
      onPress={onPress}
      style={styles.button}
    >
      <Text style={[styles.symbol, isDisabled && styles.disabledSymbol]}>{symbol}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingLeft: spacing[16],
    paddingRight: spacing[8],
    borderRadius: radius[12],
    backgroundColor: colors.bgSubtle,
  },
  // Figma는 Medium 16. 16 Medium 텍스트 스타일이 없어 굵기만 바꿔 쓴다.
  label: {
    ...textStyles.body16Regular,
    fontFamily: fontFamilies.medium,
    flexShrink: 1,
    color: colors.textPrimary,
  },
  stepper: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    width: sizes.stepperWidth,
    height: sizes.optionRowHeight,
  },
  button: {
    alignItems: 'center',
    justifyContent: 'center',
    width: sizes.stepperButton,
    height: sizes.stepperButton,
    borderRadius: radius.full,
    backgroundColor: colors.bgSubtle,
  },
  value: {
    ...textStyles.number24Bold,
    color: colors.textPrimary,
  },
  symbol: {
    ...textStyles.symbol20Medium,
    color: colors.textPrimary,
  },
  disabledSymbol: {
    color: colors.textMuted,
  },
});

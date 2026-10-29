import { Pressable, StyleSheet, Text } from 'react-native';

import { colors } from '@/theme/colors';
import { radius, sizes, spacing } from '@/theme/spacing';
import { textStyles } from '@/theme/typography';

const BUTTON_HEIGHTS = {
  large: sizes.buttonLarge, // Figma 기본 56px
  medium: sizes.buttonSheet, // 시트 하단 52px
  small: sizes.buttonMedium, // 카드 안 44px
} as const;

interface ButtonProps {
  label: string;
  onPress?: () => void;
  size?: keyof typeof BUTTON_HEIGHTS;
  isDisabled?: boolean;
}

/** Figma Button(`4:14`)의 Dark 스타일. 눌리면 더 짙은 남색, 비활성이면 회색이다. */
export function Button({ label, onPress, size = 'large', isDisabled = false }: ButtonProps) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: isDisabled }}
      disabled={isDisabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.container,
        { height: BUTTON_HEIGHTS[size] },
        pressed && styles.pressed,
        isDisabled && styles.disabled,
      ]}
    >
      <Text style={[styles.label, isDisabled && styles.disabledLabel]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  container: {
    alignItems: 'center',
    justifyContent: 'center',
    alignSelf: 'stretch',
    paddingHorizontal: spacing[16],
    borderRadius: radius[16],
    backgroundColor: colors.textAccent,
  },
  pressed: {
    backgroundColor: colors.actionPressed,
  },
  disabled: {
    backgroundColor: colors.actionDisabled,
  },
  label: {
    ...textStyles.button16Bold,
    color: colors.textInverse,
  },
  disabledLabel: {
    color: colors.textDisabled,
  },
});

import { Pressable, StyleSheet, Text } from 'react-native';

import { colors, inputButtonShadow } from '@/theme/colors';
import { fineSpacing, radius, spacing } from '@/theme/spacing';
import { textStyles } from '@/theme/typography';

interface InputButtonProps {
  onPress: () => void;
  accessibilityLabel?: string;
}

/**
 * 조건 줄 오른쪽의 작은 흰 [입력하기] 버튼(Figma `783:1156`).
 * 상태 배지(알약 모양)와 구분되게 모서리 8의 사각 버튼으로 둔다.
 */
export function InputButton({ onPress, accessibilityLabel }: InputButtonProps) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      onPress={onPress}
      hitSlop={spacing[4]}
      style={({ pressed }) => [styles.container, pressed && styles.pressed]}
    >
      <Text style={styles.label}>입력하기</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  container: {
    paddingHorizontal: spacing[12],
    paddingVertical: fineSpacing[6],
    borderRadius: radius[8],
    backgroundColor: colors.surface,
    boxShadow: inputButtonShadow,
  },
  pressed: {
    backgroundColor: colors.surfaceSelected,
  },
  label: {
    ...textStyles.caption12Bold,
    color: colors.textAccent,
  },
});

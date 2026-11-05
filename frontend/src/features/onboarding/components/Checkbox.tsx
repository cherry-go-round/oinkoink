import { Pressable, StyleSheet, Text, View } from 'react-native';

import { colors } from '@/theme/colors';
import { fineSpacing, radius, sizes, spacing } from '@/theme/spacing';
import { textStyles } from '@/theme/typography';

// Figma 체크박스 테두리 굵기(1.5px)
const CHECKBOX_BORDER = 1.5;

/** 체크박스 네모(Figma Selection Control `4:32` Type=Checkbox). */
export function Checkbox({ isChecked }: { isChecked: boolean }) {
  return (
    <View style={[styles.box, isChecked && styles.checkedBox]}>
      {isChecked && <Text style={styles.mark}>✓</Text>}
    </View>
  );
}

interface CheckLineProps {
  label: string;
  isChecked: boolean;
  onPress: () => void;
}

/** 체크박스 한 줄(Figma Check Line). 바탕 없이 체크박스와 문구만 있다. */
export function CheckLine({ label, isChecked, onPress }: CheckLineProps) {
  return (
    <Pressable
      accessibilityRole="checkbox"
      accessibilityState={{ checked: isChecked }}
      onPress={onPress}
      style={styles.line}
    >
      <Checkbox isChecked={isChecked} />
      <Text style={styles.lineLabel}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  box: {
    alignItems: 'center',
    justifyContent: 'center',
    width: sizes.checkbox,
    height: sizes.checkbox,
    borderWidth: CHECKBOX_BORDER,
    borderColor: colors.border,
    borderRadius: radius[6],
    backgroundColor: colors.surface,
  },
  checkedBox: {
    borderColor: colors.textAccent,
    backgroundColor: colors.textAccent,
  },
  mark: {
    ...textStyles.body14Bold,
    color: colors.textInverse,
  },
  line: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: fineSpacing[10],
    paddingVertical: spacing[8],
  },
  lineLabel: {
    ...textStyles.body15Medium,
    flexShrink: 1,
    color: colors.textPrimary,
  },
});

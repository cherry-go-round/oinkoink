import type { ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { colors } from '@/theme/colors';
import { fineSpacing, radius, sizes, spacing } from '@/theme/spacing';
import { textStyles } from '@/theme/typography';

// 입력 중인 칸의 테두리 굵기(Figma Input Field Focus 1.5px)
const FOCUSED_BORDER = 1.5;

interface FieldBoxProps {
  label: string;
  isFocused?: boolean;
  /** 입력칸 아래 안내·오류 문구 */
  message?: string | null;
  children: ReactNode;
}

/** 이름 + 입력칸 틀(Figma Input Field `4:45`). 안에 TextInput이나 선택값을 넣는다. */
export function FieldBox({ label, isFocused = false, message, children }: FieldBoxProps) {
  return (
    <View style={styles.container}>
      <Text style={styles.label}>{label}</Text>
      <View style={[styles.box, isFocused && styles.focusedBox]}>{children}</View>
      {message ? (
        <Text accessibilityRole="alert" style={styles.message}>
          {message}
        </Text>
      ) : null}
    </View>
  );
}

export const fieldTextStyle = {
  ...textStyles.body16Regular,
  color: colors.textPrimary,
};

const styles = StyleSheet.create({
  container: {
    alignSelf: 'stretch',
    gap: fineSpacing[6],
  },
  label: {
    ...textStyles.caption12Medium,
    color: colors.textSecondary,
  },
  box: {
    flexDirection: 'row',
    alignItems: 'center',
    height: sizes.inputFieldHeight,
    paddingHorizontal: spacing[16],
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius[12],
    backgroundColor: colors.surface,
  },
  focusedBox: {
    borderWidth: FOCUSED_BORDER,
    borderColor: colors.textAccent,
  },
  message: {
    ...textStyles.caption12Regular,
    color: colors.statusError,
  },
});

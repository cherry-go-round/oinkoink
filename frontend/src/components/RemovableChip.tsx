import { Pressable, StyleSheet, Text } from 'react-native';

import { colors } from '@/theme/colors';
import { fineSpacing, radius, sizes, spacing } from '@/theme/spacing';
import { textStyles } from '@/theme/typography';

import { Icon } from './Icon';

interface RemovableChipProps {
  label: string;
  onRemove: () => void;
}

/** 고른 값을 보여 주고 ✕로 빼는 칩(Figma 「Chip / 선택됨 (지우기)」, 홈 기준 컴포넌트). */
export function RemovableChip({ label, onRemove }: RemovableChipProps) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${label} 빼기`}
      onPress={onRemove}
      style={styles.chip}
    >
      <Text style={styles.label}>{label}</Text>
      <Icon name="x" size={14} color={colors.textAccent} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[4],
    height: sizes.regionChipHeight,
    paddingLeft: spacing[12],
    paddingRight: fineSpacing[10],
    borderRadius: radius.full,
    backgroundColor: colors.bgInfo,
  },
  label: {
    ...textStyles.body14Bold,
    color: colors.textAccent,
  },
});

import { Pressable, StyleSheet, Text } from 'react-native';

import { Icon } from '@/components/Icon';
import { colors } from '@/theme/colors';
import { radius, sizes, spacing } from '@/theme/spacing';
import { textStyles } from '@/theme/typography';

import { Checkbox } from './Checkbox';

interface OptionRowProps {
  label: string;
  isSelected: boolean;
  onPress: () => void;
  /** radio: 하나만 고름(고른 줄만 ✓), checkbox: 여러 개 고름(오른쪽 네모) */
  type: 'radio' | 'checkbox';
}

/** 온보딩 선택 줄(Figma Choice Row 56px · 복수 선택은 'Choice Row / 복수 선택'). */
export function OptionRow({ label, isSelected, onPress, type }: OptionRowProps) {
  return (
    <Pressable
      accessibilityRole={type}
      accessibilityState={{ checked: isSelected }}
      onPress={onPress}
      style={[styles.container, isSelected && styles.selected]}
    >
      <Text style={isSelected ? styles.selectedLabel : styles.label}>{label}</Text>
      {type === 'checkbox' ? (
        <Checkbox isChecked={isSelected} />
      ) : (
        isSelected && <Icon name="check" size={20} color={colors.textAccent} />
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing[8],
    minHeight: sizes.optionRowHeight,
    paddingHorizontal: spacing[16],
    borderRadius: radius[12],
    backgroundColor: colors.bgSubtle,
  },
  selected: {
    backgroundColor: colors.surfaceSelected,
  },
  label: {
    ...textStyles.body16Medium,
    flexShrink: 1,
    color: colors.textPrimary,
  },
  selectedLabel: {
    ...textStyles.body16Bold,
    flexShrink: 1,
    color: colors.textAccent,
  },
});

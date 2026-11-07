import { Pressable, StyleSheet, Text, View } from 'react-native';

import { colors } from '@/theme/colors';
import { fineSpacing, radius, spacing } from '@/theme/spacing';
import { textStyles } from '@/theme/typography';

interface ChoiceChipsProps<T extends string | boolean> {
  options: { value: T; label: string }[];
  value: T | null;
  onChange: (value: T) => void;
  /** 고정된 값(온보딩 카드의 관계·같은 등본)은 보여 주기만 한다 */
  isDisabled?: boolean;
  /** 자녀별 카드 안의 작은 버튼(Figma `1152:5304`) */
  isCompact?: boolean;
}

/** 시트 안의 작은 선택 버튼. 세대원 관계와 자녀별 예/아니오에 쓴다(Figma `1169:4698`·`1152:5304`). */
export function ChoiceChips<T extends string | boolean>({
  options,
  value,
  onChange,
  isDisabled = false,
  isCompact = false,
}: ChoiceChipsProps<T>) {
  return (
    <View style={styles.container}>
      {options.map((option) => {
        const isSelected = option.value === value;
        return (
          <Pressable
            key={String(option.value)}
            accessibilityRole="radio"
            accessibilityState={{ checked: isSelected, disabled: isDisabled }}
            disabled={isDisabled}
            onPress={() => onChange(option.value)}
            style={[
              styles.chip,
              isCompact && styles.compact,
              isSelected && styles.selected,
              isDisabled && styles.disabled,
            ]}
          >
            <Text style={[styles.label, isSelected && styles.selectedLabel]}>{option.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing[8],
  },
  chip: {
    flexGrow: 1,
    alignItems: 'center',
    paddingVertical: fineSpacing[14],
    paddingHorizontal: spacing[16],
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius[12],
    backgroundColor: colors.surface,
  },
  compact: {
    flexGrow: 0,
    minWidth: spacing[40] * 2,
    paddingVertical: spacing[8],
  },
  // 고른 버튼은 디자인 시스템의 행동 색(color/action/primary, navy/800)으로 저장 버튼과 같은 남색이다.
  selected: {
    borderColor: colors.textAccent,
    backgroundColor: colors.textAccent,
  },
  disabled: {
    opacity: 0.5,
  },
  label: {
    ...textStyles.body14Bold,
    color: colors.textPrimary,
  },
  selectedLabel: {
    color: colors.surface,
  },
});

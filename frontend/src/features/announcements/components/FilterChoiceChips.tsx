import { Pressable, StyleSheet, Text, View } from 'react-native';

import { colors } from '@/theme/colors';
import { fineSpacing, radius, sizes, spacing } from '@/theme/spacing';
import { textStyles } from '@/theme/typography';

interface FilterChoiceChipsProps<T extends string> {
  /** 코드 → 화면 문구. 선택지와 순서도 이 표를 따른다 */
  labels: Record<T, string>;
  selected: readonly T[];
  onToggle: (value: T) => void;
}

/**
 * 필터 선택 칩(Figma 11/12 `2059:775`·`2057:1688`). 전체 필터와 칩별 시트가 같이 쓴다.
 * 외곽선 없이 연파랑 바탕, 고르면 남색 바탕 + 흰 글자. 여러 개 고를 수 있다.
 */
export function FilterChoiceChips<T extends string>({
  labels,
  selected,
  onToggle,
}: FilterChoiceChipsProps<T>) {
  const values = Object.keys(labels) as T[];
  return (
    <View style={styles.chips}>
      {values.map((value) => {
        const isSelected = selected.includes(value);
        return (
          <Pressable
            key={value}
            accessibilityRole="checkbox"
            accessibilityState={{ checked: isSelected }}
            onPress={() => onToggle(value)}
            style={[styles.chip, isSelected && styles.selectedChip]}
          >
            <Text style={isSelected ? styles.selectedLabel : styles.label}>{labels[value]}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  chips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing[8],
  },
  chip: {
    alignItems: 'center',
    justifyContent: 'center',
    height: sizes.sheetChipHeight,
    paddingHorizontal: fineSpacing[14],
    borderRadius: radius.full,
    backgroundColor: colors.bgInfo,
  },
  selectedChip: {
    backgroundColor: colors.textAccent,
  },
  label: {
    ...textStyles.body14Medium,
    color: colors.textPrimary,
  },
  selectedLabel: {
    ...textStyles.body14Medium,
    color: colors.textInverse,
  },
});

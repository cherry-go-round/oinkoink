import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { colors } from '@/theme/colors';
import { fineSpacing, radius, sizes, spacing } from '@/theme/spacing';
import { textStyles } from '@/theme/typography';

import { getPlaceColor } from '../../complexMap';
import type { NearbyCategory } from '../../types';

interface NearbyCategoryChipsProps {
  categories: NearbyCategory[];
  selectedCode: string;
  onSelect: (code: string) => void;
}

/**
 * 생활시설 종류 칩(-520). 가로로 스크롤되고 하나만 고른다. 색 점은 지도 점과 같은 색이고, 고른 칩은 남색이다.
 */
export function NearbyCategoryChips({
  categories,
  selectedCode,
  onSelect,
}: NearbyCategoryChipsProps) {
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      style={styles.scroll}
      contentContainerStyle={styles.chips}
    >
      {categories.map((category) => {
        const isSelected = category.code === selectedCode;
        return (
          <Pressable
            key={category.code}
            accessibilityRole="button"
            accessibilityState={{ selected: isSelected }}
            onPress={() => onSelect(category.code)}
            style={[styles.chip, isSelected && styles.selectedChip]}
          >
            <View style={[styles.dot, { backgroundColor: getPlaceColor(category.code) }]} />
            <Text style={isSelected ? styles.selectedLabel : styles.label}>{category.label}</Text>
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  scroll: {
    flexGrow: 0,
  },
  chips: {
    gap: spacing[8],
    paddingVertical: fineSpacing[2],
  },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: fineSpacing[6],
    height: sizes.chipHeight,
    paddingHorizontal: fineSpacing[14],
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.full,
    backgroundColor: colors.surface,
  },
  selectedChip: {
    borderColor: colors.textAccent,
    backgroundColor: colors.textAccent,
  },
  dot: {
    width: 8,
    height: 8,
    borderRadius: radius.full,
    borderWidth: 1,
    borderColor: colors.surface,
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

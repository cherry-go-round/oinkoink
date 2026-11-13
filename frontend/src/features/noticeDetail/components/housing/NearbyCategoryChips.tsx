import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { Tossface } from '@/components/Tossface';
import { colors } from '@/theme/colors';
import { fineSpacing, radius, sizes, spacing } from '@/theme/spacing';
import { textStyles } from '@/theme/typography';

import { getPlaceTossface } from '../../complexMap';
import type { NearbyCategory } from '../../types';

interface NearbyCategoryChipsProps {
  categories: NearbyCategory[];
  selectedCode: string;
  onSelect: (code: string) => void;
}

/**
 * 생활시설 종류 칩(Figma 「주변 시설 칩 · 11종」 `2169:5733`, -746). 가로로 넘기고 하나만 고른다.
 * 기본은 연파랑 바탕에 토스페이스 그림 16, 고른 칩은 남색 바탕에 흰 글자이고 그림을 흰 원(22) 안에 둔다
 * (어두운 그림도 남색에 묻히지 않게).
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
        const tossface = getPlaceTossface(category.code);
        return (
          <Pressable
            key={category.code}
            accessibilityRole="button"
            accessibilityState={{ selected: isSelected }}
            onPress={() => onSelect(category.code)}
            style={[styles.chip, isSelected && styles.selectedChip]}
          >
            {tossface && isSelected ? (
              <View style={styles.disc}>
                <Tossface name={tossface} size={16} />
              </View>
            ) : null}
            {tossface && !isSelected ? <Tossface name={tossface} size={16} /> : null}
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
    paddingLeft: spacing[12],
    paddingRight: fineSpacing[14],
    borderRadius: radius.full,
    backgroundColor: colors.bgInfo,
  },
  // 흰 원(22)만큼 왼쪽 여백을 줄여 글자 자리를 맞춘다(Figma 왼쪽 7)
  selectedChip: {
    paddingLeft: fineSpacing[7],
    backgroundColor: colors.textAccent,
  },
  disc: {
    alignItems: 'center',
    justifyContent: 'center',
    width: sizes.chipEmojiDisc,
    height: sizes.chipEmojiDisc,
    borderRadius: radius.full,
    backgroundColor: colors.surface,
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

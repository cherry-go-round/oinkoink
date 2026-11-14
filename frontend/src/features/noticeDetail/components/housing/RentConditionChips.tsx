import { Pressable, ScrollView, StyleSheet, Text } from 'react-native';

import { colors } from '@/theme/colors';
import { fineSpacing, radius, sizes, spacing } from '@/theme/spacing';
import { textStyles } from '@/theme/typography';

interface RentConditionChip {
  /** A17 `rentConditionId` */
  key: string;
  /** 칩 이름. 예: '「가」군', '소득 50% 이하' */
  label: string;
}

interface RentConditionChipsProps {
  chips: RentConditionChip[];
  selectedKey: string;
  onSelect: (key: string) => void;
}

/**
 * 같은 주택형에서 조건마다 금액이 다를 때 조건을 고르는 칩(-793). 주택형 탭 아래, 금액 상자 위에 둔다.
 * 시안이 없어 주택형 탭보다 낮은 단계로, 회색 바탕 칩에 고른 칩만 남색 바탕·흰 글자로 둔다.
 */
export function RentConditionChips({ chips, selectedKey, onSelect }: RentConditionChipsProps) {
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      style={styles.scroll}
      contentContainerStyle={styles.chips}
      accessibilityLabel="금액 조건"
    >
      {chips.map((chip) => {
        const isSelected = chip.key === selectedKey;
        return (
          <Pressable
            key={chip.key}
            accessibilityRole="button"
            accessibilityState={{ selected: isSelected }}
            onPress={() => onSelect(chip.key)}
            style={[styles.chip, isSelected && styles.selectedChip]}
          >
            <Text style={isSelected ? styles.selectedLabel : styles.label}>{chip.label}</Text>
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
    justifyContent: 'center',
    height: sizes.chipHeight,
    paddingHorizontal: fineSpacing[14],
    borderRadius: radius.full,
    backgroundColor: colors.bgSubtle,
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

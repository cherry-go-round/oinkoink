import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { colors } from '@/theme/colors';
import { fineSpacing, radius, sizes, spacing } from '@/theme/spacing';
import { textStyles } from '@/theme/typography';

import { getRegionChipLabel } from '../filters';
import type { AnnouncementFilters } from '../types';

interface FilterChipsProps {
  filters: AnnouncementFilters;
  onFilterPress: () => void;
}

/**
 * 목록 위 가로 스크롤 필터 칩(Figma `354:263`). 고른 축은 남색으로 표시한다.
 * 칩마다 따로 여는 선택창은 Figma에 없어 모두 전체 필터 시트를 연다.
 */
export function FilterChips({ filters, onFilterPress }: FilterChipsProps) {
  const chips = [
    { key: 'region', label: getRegionChipLabel(filters.regions), isActive: true },
    { key: 'applicant', label: '신청대상', isActive: filters.applicantTypes.length > 0 },
    { key: 'supply', label: '공급유형', isActive: filters.supplyTypes.length > 0 },
    { key: 'agency', label: '공급주체', isActive: filters.agencies.length > 0 },
  ];

  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      style={styles.scroll}
      contentContainerStyle={styles.chips}
    >
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="전체 필터 열기"
        onPress={onFilterPress}
        style={[styles.chip, styles.filterChip]}
      >
        <View style={styles.filterIcon}>
          <View style={[styles.filterIconBar, styles.filterIconBarLong]} />
          <View style={[styles.filterIconBar, styles.filterIconBarMiddle]} />
          <View style={[styles.filterIconBar, styles.filterIconBarShort]} />
        </View>
        <Text style={styles.label}>필터</Text>
      </Pressable>
      {chips.map((chip) => (
        <Pressable
          key={chip.key}
          accessibilityRole="button"
          onPress={onFilterPress}
          style={[styles.chip, chip.isActive && styles.activeChip]}
        >
          <Text style={chip.isActive ? styles.activeLabel : styles.label}>{chip.label}</Text>
        </Pressable>
      ))}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  scroll: {
    flexGrow: 0,
    marginHorizontal: -spacing[20],
  },
  chips: {
    gap: spacing[8],
    paddingHorizontal: spacing[20],
    paddingVertical: fineSpacing[2],
  },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    height: sizes.chipHeight,
    paddingHorizontal: fineSpacing[14],
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.full,
    backgroundColor: colors.surface,
  },
  filterChip: {
    gap: fineSpacing[6],
    paddingLeft: spacing[12],
  },
  activeChip: {
    borderColor: colors.textAccent,
    backgroundColor: colors.textAccent,
  },
  label: {
    ...textStyles.body14Medium,
    color: colors.textPrimary,
  },
  activeLabel: {
    ...textStyles.body14Medium,
    color: colors.textInverse,
  },
  // Figma filter icon(`354:265`): 길이가 줄어드는 막대 세 개.
  filterIcon: {
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing[4],
    width: sizes.iconMedium,
    height: sizes.iconMedium,
  },
  filterIconBar: {
    height: sizes.filterIconBarHeight,
    borderRadius: 1,
    backgroundColor: colors.textPrimary,
  },
  filterIconBarLong: {
    width: 14,
  },
  filterIconBarMiddle: {
    width: 9,
  },
  filterIconBarShort: {
    width: 4,
  },
});

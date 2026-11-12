import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { colors } from '@/theme/colors';
import { fineSpacing, radius, sizes, spacing } from '@/theme/spacing';
import { textStyles } from '@/theme/typography';

import { getRegionChipLabel, hasFilterGroupSelection, type FilterGroupKey } from '../filters';
import { FILTER_GROUP_TITLES } from '../labels';
import type { AnnouncementFilters } from '../types';

/** 누른 칩. `all` = 「필터」(전체 필터), `region` = 지역 칩(관심 지역), 그 밖은 그 항목 시트 */
export type FilterChipKind = 'all' | 'region' | FilterGroupKey;

const GROUP_CHIPS: FilterGroupKey[] = ['applicant', 'supply', 'agency'];

interface FilterChipsProps {
  filters: AnnouncementFilters;
  onChipPress: (kind: FilterChipKind) => void;
}

/**
 * 목록 위 가로 스크롤 필터 칩(Figma 공고 목록 11/12 `2047:522`). 외곽선 없이 연파랑 바탕이고, 고른 축은 남색으로 표시한다.
 * 「필터」는 전체 필터, 지역 칩은 관심 지역, 그 밖의 칩은 그 항목만 담은 시트를 연다(-708).
 */
export function FilterChips({ filters, onChipPress }: FilterChipsProps) {
  const chips: { key: FilterChipKind; label: string; isActive: boolean }[] = [
    { key: 'region', label: getRegionChipLabel(filters.regions), isActive: true },
    ...GROUP_CHIPS.map((group) => ({
      key: group,
      label: FILTER_GROUP_TITLES[group],
      isActive: hasFilterGroupSelection(filters, group),
    })),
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
        onPress={() => onChipPress('all')}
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
          onPress={() => onChipPress(chip.key)}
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
    borderRadius: radius.full,
    backgroundColor: colors.bgInfo,
  },
  filterChip: {
    gap: fineSpacing[6],
    paddingLeft: spacing[12],
  },
  activeChip: {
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

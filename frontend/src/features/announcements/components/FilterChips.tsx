import { useEffect, useState, type ReactNode } from 'react';
import { Animated, Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { useReduceMotion } from '@/hooks/useReduceMotion';
import { colors } from '@/theme/colors';
import { fineSpacing, radius, sizes, spacing } from '@/theme/spacing';
import { textStyles } from '@/theme/typography';

import { getRegionChipLabel, hasFilterGroupSelection, type FilterGroupKey } from '../filters';
import { FILTER_GROUP_TITLES } from '../labels';
import type { AnnouncementFilters } from '../types';

/** 누른 칩. `all` = 「필터」(전체 필터), `region` = 지역 칩(관심 지역), 그 밖은 그 항목 시트 */
export type FilterChipKind = 'all' | 'region' | FilterGroupKey;

const GROUP_CHIPS: FilterGroupKey[] = ['applicant', 'supply', 'agency'];

// Figma 주석 ② `2047:522`: 누르는 동안 0.96배(100ms), 고른 상태가 바뀌면 색 크로스페이드(150ms)
const PRESSED_SCALE = 0.96;
const PRESS_DURATION = 100;
const COLOR_FADE_DURATION = 150;

interface FilterChipsProps {
  filters: AnnouncementFilters;
  onChipPress: (kind: FilterChipKind) => void;
}

/**
 * 목록 위 가로 스크롤 필터 칩(Figma 공고 목록 11/12 `2047:522`). 외곽선 없이 연파랑 바탕이고, 고른 축은 남색으로 표시한다.
 * 「필터」는 전체 필터, 지역 칩은 관심 지역, 그 밖의 칩은 그 항목만 담은 시트를 연다(-708).
 * 누르는 동안 0.96배, 고른 상태가 바뀌면 바탕·글자 색이 크로스페이드한다(-710). 「동작 줄이기」면 크기 변화 없이 색만 바뀐다.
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
      <FilterChip
        accessibilityLabel="전체 필터 열기"
        label="필터"
        isActive={false}
        onPress={() => onChipPress('all')}
        icon={
          <View style={styles.filterIcon}>
            <View style={[styles.filterIconBar, styles.filterIconBarLong]} />
            <View style={[styles.filterIconBar, styles.filterIconBarMiddle]} />
            <View style={[styles.filterIconBar, styles.filterIconBarShort]} />
          </View>
        }
      />
      {chips.map((chip) => (
        <FilterChip
          key={chip.key}
          label={chip.label}
          isActive={chip.isActive}
          onPress={() => onChipPress(chip.key)}
        />
      ))}
    </ScrollView>
  );
}

interface FilterChipProps {
  label: string;
  isActive: boolean;
  onPress: () => void;
  accessibilityLabel?: string;
  /** 글자 앞 아이콘(「필터」 칩) */
  icon?: ReactNode;
}

/**
 * 칩 하나. 크기(0.96배)는 네이티브로, 색은 JS로 움직여서 둘을 다른 층에 둔다
 * (한 층에서 네이티브·JS 드라이버를 섞지 않는다).
 */
function FilterChip({ label, isActive, onPress, accessibilityLabel, icon }: FilterChipProps) {
  const isReduceMotion = useReduceMotion();
  const [scale] = useState(() => new Animated.Value(1));
  const [activeProgress] = useState(() => new Animated.Value(isActive ? 1 : 0));

  useEffect(() => {
    const animation = Animated.timing(activeProgress, {
      toValue: isActive ? 1 : 0,
      duration: COLOR_FADE_DURATION,
      useNativeDriver: false,
    });
    animation.start();
    return () => animation.stop();
  }, [activeProgress, isActive]);

  function animateScale(toValue: number) {
    if (isReduceMotion) {
      return;
    }
    Animated.timing(scale, { toValue, duration: PRESS_DURATION, useNativeDriver: true }).start();
  }

  const backgroundColor = activeProgress.interpolate({
    inputRange: [0, 1],
    outputRange: [colors.bgInfo, colors.textAccent],
  });
  const color = activeProgress.interpolate({
    inputRange: [0, 1],
    outputRange: [colors.textPrimary, colors.textInverse],
  });

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ selected: isActive }}
      onPress={onPress}
      onPressIn={() => animateScale(PRESSED_SCALE)}
      onPressOut={() => animateScale(1)}
    >
      <Animated.View style={{ transform: [{ scale }] }}>
        <Animated.View style={[styles.chip, icon ? styles.filterChip : null, { backgroundColor }]}>
          {icon}
          <Animated.Text style={[styles.label, { color }]}>{label}</Animated.Text>
        </Animated.View>
      </Animated.View>
    </Pressable>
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
  },
  filterChip: {
    gap: fineSpacing[6],
    paddingLeft: spacing[12],
  },
  label: {
    ...textStyles.body14Medium,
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

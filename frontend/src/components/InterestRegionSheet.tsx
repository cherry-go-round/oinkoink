import { useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button } from '@/components/Button';
import { ChoiceRow } from '@/components/ChoiceRow';
import { Icon } from '@/components/Icon';
import { RemovableChip } from '@/components/RemovableChip';
import { SearchField } from '@/components/SearchField';
import { colors } from '@/theme/colors';
import { fineSpacing, radius, sizes, spacing } from '@/theme/spacing';
import { textStyles } from '@/theme/typography';
import {
  getRegionLabel,
  isSameRegion,
  NATIONWIDE,
  toggleRegionInSelection,
} from '@/utils/region/region';
import { findRegionByLabel } from '@/utils/region/regionData';
import type { InterestRegion, RegionOption } from '@/utils/region/types';

interface InterestRegionSheetProps {
  regionOptions: RegionOption[];
  initialRegions: InterestRegion[];
  onApply: (regions: InterestRegion[]) => void;
  onClose: () => void;
  error?: string | null;
}

/**
 * 관심 지역 선택 전체 화면(Figma `2012:1301`). 홈·공고 목록·내 정보에서 전체 화면 모달로 연다.
 * 꽉 찬 페이지가 시트처럼 밀려 올라오면 어색해서 페이드로 바뀐다(11/11 결정).
 * 열 때마다 새로 그려지므로 닫으면 고르던 내용은 버려지고, '적용하기'를 눌러야 반영된다.
 */
export function InterestRegionSheet({
  regionOptions,
  initialRegions,
  onApply,
  onClose,
  error,
}: InterestRegionSheetProps) {
  const insets = useSafeAreaInsets();
  const [selectedRegions, setSelectedRegions] = useState(initialRegions);
  const [activeProvince, setActiveProvince] = useState(
    () => initialRegions.at(-1)?.province ?? NATIONWIDE,
  );
  const [query, setQuery] = useState('');

  const trimmedQuery = query.trim();
  const visibleRegions =
    trimmedQuery === ''
      ? listProvinceRegions(regionOptions, activeProvince)
      : filterRegionsByQuery(regionOptions, trimmedQuery);

  function handleRegionPress(region: InterestRegion) {
    setSelectedRegions((previous) => toggleRegionInSelection(previous, region));
  }

  return (
    <Modal animationType="fade" statusBarTranslucent onRequestClose={onClose}>
      <View style={[styles.screen, { paddingTop: insets.top }]}>
        <View style={styles.appBar}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="닫기"
            hitSlop={spacing[8]}
            onPress={onClose}
            style={styles.appBarSide}
          >
            <Icon name="x" size={24} color={colors.textPrimary} />
          </Pressable>
          <Text accessibilityRole="header" style={styles.title}>
            관심 지역 선택
          </Text>
          <View style={styles.appBarSide} />
        </View>

        <View style={styles.body}>
          <Text style={styles.description}>
            {'살고 싶은 지역의 공고를 모아 볼게요.\n여러 곳을 고를 수 있어요.'}
          </Text>

          <View style={styles.searchRow}>
            <SearchField
              value={query}
              onChangeText={setQuery}
              onSubmit={() => undefined}
              onClear={() => setQuery('')}
              placeholder="시·군·구 이름으로 찾기"
            />
          </View>

          {selectedRegions.length > 0 && (
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              style={styles.chipScroll}
              contentContainerStyle={styles.chips}
            >
              {selectedRegions.map((region) => (
                <RemovableChip
                  key={getRegionLabel(region)}
                  label={getRegionLabel(region)}
                  onRemove={() => handleRegionPress(region)}
                />
              ))}
            </ScrollView>
          )}

          <View style={styles.lists}>
            <ScrollView style={styles.provinceList} contentContainerStyle={styles.listContent}>
              {regionOptions.map(({ province }) => {
                const isActive = trimmedQuery === '' && province === activeProvince;
                return (
                  <Pressable
                    key={province}
                    accessibilityRole="tab"
                    accessibilityState={{ selected: isActive }}
                    onPress={() => {
                      setActiveProvince(province);
                      setQuery('');
                    }}
                    style={[styles.province, isActive && styles.activeProvince]}
                  >
                    <Text style={isActive ? styles.activeProvinceLabel : styles.provinceLabel}>
                      {province}
                    </Text>
                  </Pressable>
                );
              })}
            </ScrollView>

            <ScrollView style={styles.districtList} contentContainerStyle={styles.listContent}>
              {visibleRegions.length === 0 ? (
                <Text style={styles.emptyResult}>검색 결과가 없어요</Text>
              ) : (
                visibleRegions.map((region) => (
                  <ChoiceRow
                    key={getRegionLabel(region)}
                    variant="menu"
                    label={
                      trimmedQuery === '' && region.district !== null
                        ? region.district
                        : getRegionLabel(region)
                    }
                    isSelected={selectedRegions.some((item) => isSameRegion(item, region))}
                    onPress={() => handleRegionPress(region)}
                  />
                ))
              )}
            </ScrollView>
          </View>
        </View>

        <View style={[styles.footer, { paddingBottom: spacing[12] + insets.bottom }]}>
          {error && (
            <Text accessibilityRole="alert" style={styles.error}>
              {error}
            </Text>
          )}
          <Button
            label={`${selectedRegions.length}곳 적용하기`}
            isDisabled={selectedRegions.length === 0}
            onPress={() => onApply(selectedRegions)}
          />
        </View>
      </View>
    </Modal>
  );
}

/** 시·도 하나의 '전체'와 시·군·구 목록. */
function listProvinceRegions(regionOptions: RegionOption[], province: string): InterestRegion[] {
  const option = regionOptions.find((item) => item.province === province);
  if (option === undefined) {
    return [];
  }
  return [null, ...option.districts]
    .map((district) => findRegionByLabel(province, district))
    .filter((region): region is InterestRegion => region !== undefined);
}

/** 시·도 이름이나 시·군·구 이름에 검색어가 들어간 지역. */
function filterRegionsByQuery(regionOptions: RegionOption[], query: string): InterestRegion[] {
  return regionOptions.flatMap(({ province, districts }) =>
    [null, ...districts]
      .filter((district) => province.includes(query) || district?.includes(query))
      .map((district) => findRegionByLabel(province, district))
      .filter((region): region is InterestRegion => region !== undefined),
  );
}

// Figma 「관심 지역 선택 · 전체 화면」(`2012:1301`). 두 칸의 줄 높이(44)·간격(2)·위아래 여백(6)을 맞춰 줄이 나란히 온다.
const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.surface,
  },
  appBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    height: sizes.topAppBarHeight,
    paddingHorizontal: spacing[16],
  },
  appBarSide: {
    width: spacing[24],
    height: spacing[24],
  },
  title: {
    ...textStyles.body16Bold,
    color: colors.textPrimary,
  },
  body: {
    flex: 1,
    gap: spacing[16],
    paddingTop: spacing[8],
    paddingBottom: spacing[16],
    paddingHorizontal: spacing[20],
  },
  description: {
    ...textStyles.body14Regular,
    color: colors.textSecondary,
  },
  searchRow: {
    flexDirection: 'row',
  },
  chipScroll: {
    flexGrow: 0,
  },
  chips: {
    gap: spacing[8],
  },
  lists: {
    flex: 1,
    flexDirection: 'row',
    gap: spacing[12],
  },
  listContent: {
    gap: fineSpacing[2],
    paddingVertical: fineSpacing[6],
  },
  provinceList: {
    flexGrow: 0,
    width: sizes.provinceListWidth,
    paddingHorizontal: fineSpacing[6],
    borderRadius: radius[16],
    backgroundColor: colors.bgSubtle,
  },
  // 긴 시·도 이름(전남광주통합특별시)은 두 줄이 되므로 높이를 고정하지 않는다
  province: {
    justifyContent: 'center',
    minHeight: sizes.choiceRowHeight,
    paddingHorizontal: spacing[12],
    borderRadius: radius[10],
  },
  activeProvince: {
    backgroundColor: colors.surface,
  },
  provinceLabel: {
    ...textStyles.body14Medium,
    color: colors.textSecondary,
  },
  activeProvinceLabel: {
    ...textStyles.body14Bold,
    color: colors.textAccent,
  },
  districtList: {
    flex: 1,
  },
  emptyResult: {
    ...textStyles.body14Regular,
    paddingVertical: spacing[16],
    textAlign: 'center',
    color: colors.textSecondary,
  },
  footer: {
    gap: spacing[8],
    paddingTop: spacing[12],
    paddingHorizontal: spacing[20],
    borderTopWidth: 1,
    borderTopColor: colors.border,
    backgroundColor: colors.surface,
  },
  error: {
    ...textStyles.body14Regular,
    color: colors.statusError,
  },
});

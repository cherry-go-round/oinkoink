import { Image } from 'expo-image';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button } from '@/components/Button';
import { ChoiceRow } from '@/components/ChoiceRow';
import { SheetModal } from '@/components/SheetModal';
import { Icon } from '@/components/Icon';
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
 * 관심 지역 선택 시트(Figma `305:75`). 열 때마다 새로 그려지므로 닫으면 고르던 내용은 버려진다.
 * '적용'을 눌러야 홈에 반영된다.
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
    <SheetModal
      onClose={onClose}
      backdropLabel="관심 지역 선택 닫기"
      sheetStyle={[styles.sheet, { paddingBottom: spacing[24] + insets.bottom }]}
    >
      {(close) => (
        <>
          <View style={styles.header}>
            <Text style={styles.title}>관심 지역 선택</Text>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="닫기"
              hitSlop={spacing[8]}
              onPress={close}
              style={styles.closeButton}
            >
              <Icon name="x" size={24} color={colors.textSecondary} />
            </Pressable>
          </View>
          <Text style={styles.description}>
            {'살고 싶은 지역의 공고를 모아볼게요.\n여러 지역을 선택할 수 있어요.'}
          </Text>

          <View style={styles.searchBox}>
            <Image source={require('@/assets/icons/search-small.svg')} style={styles.searchIcon} />
            <TextInput
              value={query}
              onChangeText={setQuery}
              placeholder="지역 검색"
              placeholderTextColor={colors.textSecondary}
              accessibilityLabel="지역 검색"
              returnKeyType="search"
              style={styles.searchInput}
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
                <Pressable
                  key={getRegionLabel(region)}
                  accessibilityRole="button"
                  accessibilityLabel={`${getRegionLabel(region)} 빼기`}
                  onPress={() => handleRegionPress(region)}
                  style={styles.chip}
                >
                  <Text style={styles.chipLabel}>{getRegionLabel(region)}</Text>
                  <Icon name="x" size={14} color={colors.textSecondary} />
                </Pressable>
              ))}
            </ScrollView>
          )}

          <View style={styles.lists}>
            <ScrollView
              style={styles.provinceList}
              contentContainerStyle={styles.provinceListContent}
            >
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

            <ScrollView
              style={styles.districtList}
              contentContainerStyle={styles.districtListContent}
            >
              {visibleRegions.length === 0 ? (
                <Text style={styles.emptyResult}>검색 결과가 없어요</Text>
              ) : (
                visibleRegions.map((region) => (
                  <ChoiceRow
                    key={getRegionLabel(region)}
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

          {error && (
            <Text accessibilityRole="alert" style={styles.error}>
              {error}
            </Text>
          )}
          <Button
            label={`${selectedRegions.length}개 지역 적용`}
            size="medium"
            isDisabled={selectedRegions.length === 0}
            onPress={() => onApply(selectedRegions)}
          />
        </>
      )}
    </SheetModal>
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

const styles = StyleSheet.create({
  sheet: {
    position: 'absolute',
    top: sizes.sheetTopOffset,
    left: 0,
    right: 0,
    bottom: 0,
    gap: spacing[16],
    paddingTop: spacing[16],
    paddingHorizontal: spacing[20],
    borderTopLeftRadius: radius[24],
    borderTopRightRadius: radius[24],
    backgroundColor: colors.surface,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[8],
  },
  title: {
    ...textStyles.title18Bold,
    flex: 1,
    color: colors.textPrimary,
  },
  closeButton: {
    alignItems: 'center',
    justifyContent: 'center',
    height: sizes.closeButton,
  },
  description: {
    ...textStyles.body14Regular,
    color: colors.textSecondary,
  },
  error: {
    ...textStyles.body14Regular,
    color: colors.statusError,
  },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[8],
    height: sizes.searchBoxHeight,
    paddingHorizontal: spacing[12],
    borderRadius: radius[12],
    backgroundColor: colors.bgSubtle,
  },
  searchIcon: {
    width: sizes.searchIcon,
    height: sizes.searchIcon,
  },
  // Android TextInput은 lineHeight를 주면 글자 윗부분이 잘려서 줄 높이를 뺀다.
  searchInput: {
    fontFamily: textStyles.body14Regular.fontFamily,
    fontSize: textStyles.body14Regular.fontSize,
    letterSpacing: textStyles.body14Regular.letterSpacing,
    flex: 1,
    height: '100%',
    paddingVertical: 0,
    color: colors.textPrimary,
  },
  chipScroll: {
    flexGrow: 0,
  },
  chips: {
    gap: spacing[8],
  },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[4],
    justifyContent: 'center',
    height: sizes.regionChipHeight,
    paddingHorizontal: fineSpacing[10],
    borderRadius: radius[16],
    backgroundColor: colors.bgSubtle,
  },
  chipLabel: {
    ...textStyles.body14Regular,
    color: colors.textSecondary,
  },
  lists: {
    flex: 1,
    flexDirection: 'row',
    gap: spacing[12],
  },
  provinceList: {
    flexGrow: 0,
    width: sizes.provinceListWidth,
    borderRadius: radius[12],
    backgroundColor: colors.bgSubtle,
  },
  provinceListContent: {
    paddingHorizontal: spacing[8],
    paddingVertical: fineSpacing[6],
  },
  province: {
    paddingVertical: spacing[12],
    paddingLeft: fineSpacing[14],
    paddingRight: fineSpacing[10],
    borderRadius: radius[8],
  },
  activeProvince: {
    backgroundColor: colors.surface,
  },
  provinceLabel: {
    ...textStyles.body14Regular,
    color: colors.textSecondary,
  },
  activeProvinceLabel: {
    ...textStyles.body14Bold,
    color: colors.textAccent,
  },
  districtList: {
    flex: 1,
  },
  districtListContent: {
    gap: spacing[4],
  },
  emptyResult: {
    ...textStyles.body14Regular,
    paddingVertical: spacing[16],
    textAlign: 'center',
    color: colors.textSecondary,
  },
});

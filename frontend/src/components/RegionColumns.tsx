import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { ChoiceRow } from '@/components/ChoiceRow';
import { colors } from '@/theme/colors';
import { fineSpacing, radius, sizes, spacing } from '@/theme/spacing';
import { textStyles } from '@/theme/typography';

/** 오른쪽 칸의 시·군·구 줄 하나 */
export interface RegionColumnRow {
  key: string;
  label: string;
  isSelected: boolean;
  onPress: () => void;
}

interface RegionColumnsProps {
  /** 왼쪽 칸 시·도 이름. 화면에 보이는 짧은 이름(예: 서울, 전남광주) */
  provinces: string[];
  /** 지금 펼친 시·도. 검색 중이면 null(왼쪽 칸에 고른 표시 없음) */
  activeProvince: string | null;
  onProvincePress: (province: string) => void;
  rows: RegionColumnRow[];
  /** 오른쪽 칸에 줄이 없을 때 문구 */
  emptyLabel: string;
}

/**
 * 지역 선택 전체 화면의 두 칸(Figma 「관심 지역 선택 · 전체 화면」 `2012:1301`). 왼쪽은 시·도 탭, 오른쪽은 시·군·구 줄이다.
 * 관심 지역 선택(`InterestRegionSheet`, 여러 곳)과 하나만 고르는 지역 선택(`form/RegionSelectScreen`, -843)이 같이 쓴다.
 * 두 칸은 각자 안에서 스크롤된다. 추가 질문 시트처럼 바텀시트 안에 놓으면 시트는 그대로이고 두 칸만 스크롤된다
 * (안드로이드에서 바깥 ScrollView 안에서도 스크롤되게 `nestedScrollEnabled`).
 */
export function RegionColumns({
  provinces,
  activeProvince,
  onProvincePress,
  rows,
  emptyLabel,
}: RegionColumnsProps) {
  return (
    <View style={styles.lists}>
      <ScrollView
        style={styles.provinceList}
        contentContainerStyle={styles.listContent}
        nestedScrollEnabled
      >
        {provinces.map((province) => {
          const isActive = province === activeProvince;
          return (
            <Pressable
              key={province}
              accessibilityRole="tab"
              accessibilityState={{ selected: isActive }}
              onPress={() => onProvincePress(province)}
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
        contentContainerStyle={styles.listContent}
        nestedScrollEnabled
      >
        {rows.length === 0 ? (
          <Text style={styles.emptyResult}>{emptyLabel}</Text>
        ) : (
          rows.map((row) => (
            <ChoiceRow
              key={row.key}
              variant="menu"
              label={row.label}
              isSelected={row.isSelected}
              onPress={row.onPress}
            />
          ))
        )}
      </ScrollView>
    </View>
  );
}

// 두 칸의 줄 높이(44)·간격(2)·위아래 여백(6)을 맞춰 줄이 나란히 온다.
const styles = StyleSheet.create({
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
});

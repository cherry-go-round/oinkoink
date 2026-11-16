import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { RegionColumns } from '@/components/RegionColumns';
import { SearchField } from '@/components/SearchField';
import { spacing } from '@/theme/spacing';
import { findProvinceCode } from '@/utils/region/regionData';

import { filterDistrictChoices, listDistrictChoices, provinceChoices } from './regionChoices';

interface RegionPickerProps {
  /** 고른 시·군·구 코드(5자리). 아직 안 골랐으면 null */
  value: string | null;
  onChange: (code: string) => void;
  /**
   * 두 칸의 높이. 바텀시트 안에 놓을 때 준다(시트는 스크롤되지 않고 두 칸만 안에서 스크롤된다).
   * 없으면 남은 높이를 다 쓴다(전체 화면).
   */
  listHeight?: number;
}

/**
 * 시·군·구 하나를 고르는 검색 + 두 칸(왼쪽 시·도, 오른쪽 시·군·구). 관심 지역 선택(Figma `2012:1301`)과 같은 모양이다(-843).
 * 하나만 고르므로 「전체」·「전국」은 없다. 일반구가 있는 시(수원시 등)는 구로 고른다.
 * 처음에는 고른 값의 시·도가 펼쳐져 있다.
 */
export function RegionPicker({ value, onChange, listHeight }: RegionPickerProps) {
  const [activeProvinceCode, setActiveProvinceCode] = useState<string | null>(
    () => (value === null ? null : findProvinceCode(value)) ?? provinceChoices[0]?.code ?? null,
  );
  const [query, setQuery] = useState('');

  const isSearching = query.trim() !== '';
  const activeProvince = provinceChoices.find((item) => item.code === activeProvinceCode);
  const choices = isSearching
    ? filterDistrictChoices(query)
    : listDistrictChoices(activeProvinceCode ?? '');

  function handleProvincePress(label: string) {
    setActiveProvinceCode(provinceChoices.find((item) => item.label === label)?.code ?? null);
    setQuery('');
  }

  return (
    <View style={[styles.container, listHeight === undefined && styles.fill]}>
      <View style={styles.searchRow}>
        <SearchField
          value={query}
          onChangeText={setQuery}
          onSubmit={() => undefined}
          onClear={() => setQuery('')}
          placeholder="시·군·구 이름으로 찾기"
        />
      </View>
      <View style={listHeight === undefined ? styles.fill : { height: listHeight }}>
        <RegionColumns
          provinces={provinceChoices.map((item) => item.label)}
          activeProvince={isSearching ? null : (activeProvince?.label ?? null)}
          onProvincePress={handleProvincePress}
          rows={choices.map((choice) => ({
            key: choice.code,
            label: isSearching ? `${choice.province} ${choice.district}` : choice.district,
            isSelected: choice.code === value,
            onPress: () => onChange(choice.code),
          }))}
          emptyLabel={isSearching ? '검색 결과가 없어요' : '고를 시·군·구가 없어요'}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: spacing[16],
  },
  fill: {
    flex: 1,
  },
  searchRow: {
    flexDirection: 'row',
  },
});

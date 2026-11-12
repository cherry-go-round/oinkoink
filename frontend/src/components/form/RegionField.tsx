import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { BottomSheet } from '@/components/BottomSheet';
import { colors } from '@/theme/colors';
import { spacing } from '@/theme/spacing';
import { textStyles } from '@/theme/typography';
import { compareDistrictName, provinceEntries, regionEntries } from '@/utils/region/regionData';

import { FieldBox, fieldTextStyle } from './FieldBox';
import { OptionRow } from './OptionRow';

interface RegionChoice {
  code: string;
  label: string;
}

const parentCodes = new Set(regionEntries.map((entry) => entry.parentCode));

// 시·도는 관심 지역과 같은 순서(수도권 먼저), 시·군·구는 가나다순(S15P31A303-700).
const provinces: RegionChoice[] = provinceEntries.map((entry) => ({
  code: entry.code,
  label: entry.fullName,
}));

/** 시·도 아래 가장 작은 단위 시·군·구. 일반구가 있는 시(수원시 등)는 구로 고른다. */
function listDistricts(provinceCode: string): RegionChoice[] {
  return regionEntries
    .filter(
      (entry) =>
        entry.provinceCode === provinceCode &&
        entry.code !== provinceCode &&
        !parentCodes.has(entry.code),
    )
    .map((entry) => ({ code: entry.code, label: entry.district ?? entry.fullName }))
    .sort((a, b) => compareDistrictName(a.label, b.label));
}

function findProvinceCode(districtCode: string): string | null {
  return regionEntries.find((entry) => entry.code === districtCode)?.provinceCode ?? null;
}

interface RegionFieldProps {
  /** 고른 시·군·구 코드(5자리). 아직 안 골랐으면 null */
  value: string | null;
  onChange: (code: string | null) => void;
}

/** 시·도 → 시·군·구 선택칸 두 개(Figma `ON 1-2`). 누르면 목록 시트가 열린다. */
export function RegionField({ value, onChange }: RegionFieldProps) {
  const [provinceCode, setProvinceCode] = useState(() =>
    value === null ? null : findProvinceCode(value),
  );
  const [openSheet, setOpenSheet] = useState<'province' | 'district' | null>(null);

  const districts = provinceCode === null ? [] : listDistricts(provinceCode);
  const provinceLabel = provinces.find((item) => item.code === provinceCode)?.label;
  const districtLabel = districts.find((item) => item.code === value)?.label;

  function handleProvinceSelect(code: string) {
    setOpenSheet(null);
    if (code !== provinceCode) {
      setProvinceCode(code);
      onChange(null);
    }
  }

  function handleDistrictSelect(code: string) {
    setOpenSheet(null);
    onChange(code);
  }

  return (
    <View style={styles.container}>
      <SelectBox
        label="시·도"
        valueLabel={provinceLabel}
        onPress={() => setOpenSheet('province')}
      />
      <SelectBox
        label="시·군·구"
        valueLabel={districtLabel}
        isDisabled={provinceCode === null}
        onPress={() => setOpenSheet('district')}
      />
      {openSheet !== null && (
        <BottomSheet
          title={openSheet === 'province' ? '시·도 선택' : '시·군·구 선택'}
          onClose={() => setOpenSheet(null)}
        >
          <ScrollView contentContainerStyle={styles.options}>
            {(openSheet === 'province' ? provinces : districts).map((item) => (
              <OptionRow
                key={item.code}
                type="radio"
                label={item.label}
                isSelected={item.code === (openSheet === 'province' ? provinceCode : value)}
                onPress={() =>
                  openSheet === 'province'
                    ? handleProvinceSelect(item.code)
                    : handleDistrictSelect(item.code)
                }
              />
            ))}
          </ScrollView>
        </BottomSheet>
      )}
    </View>
  );
}

interface SelectBoxProps {
  label: string;
  valueLabel: string | undefined;
  isDisabled?: boolean;
  onPress: () => void;
}

function SelectBox({ label, valueLabel, isDisabled = false, onPress }: SelectBoxProps) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${label} ${valueLabel ?? '선택'}`}
      accessibilityState={{ disabled: isDisabled }}
      disabled={isDisabled}
      onPress={onPress}
    >
      <FieldBox label={label}>
        <Text style={[styles.value, valueLabel === undefined && styles.placeholder]}>
          {valueLabel ?? '선택해 주세요'}
        </Text>
        <Text style={styles.arrow}>▾</Text>
      </FieldBox>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: spacing[12],
  },
  options: {
    gap: spacing[8],
  },
  value: {
    ...fieldTextStyle,
    flex: 1,
  },
  placeholder: {
    color: colors.textMuted,
  },
  arrow: {
    ...textStyles.body18Medium,
    color: colors.textSecondary,
  },
});

import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { colors } from '@/theme/colors';
import { spacing } from '@/theme/spacing';
import { textStyles } from '@/theme/typography';
import { findProvinceCode } from '@/utils/region/regionData';

import { FieldBox, fieldTextStyle } from './FieldBox';
import { findDistrictChoice, provinceChoices } from './regionChoices';
import { RegionSelectScreen } from './RegionSelectScreen';

interface RegionFieldProps {
  /** 고른 시·군·구 코드(5자리). 아직 안 골랐으면 null */
  value: string | null;
  onChange: (code: string | null) => void;
}

/**
 * 시·도·시·군·구 선택칸 두 개(Figma `ON 1-2`). 어느 칸을 눌러도 지역 선택 전체 화면이 열리고,
 * 시·군·구를 고르면 두 칸이 함께 채워진다(-843). 일반구가 있는 시(수원시 등)는 구로 고른다.
 */
export function RegionField({ value, onChange }: RegionFieldProps) {
  const [isSelecting, setIsSelecting] = useState(false);

  const provinceCode = value === null ? null : (findProvinceCode(value) ?? null);
  const provinceLabel = provinceChoices.find((item) => item.code === provinceCode)?.fullName;
  const districtLabel = value === null ? undefined : findDistrictChoice(value)?.district;

  return (
    <View style={styles.container}>
      <SelectBox label="시·도" valueLabel={provinceLabel} onPress={() => setIsSelecting(true)} />
      <SelectBox label="시·군·구" valueLabel={districtLabel} onPress={() => setIsSelecting(true)} />
      {isSelecting && (
        <RegionSelectScreen
          value={value}
          onSelect={onChange}
          onClose={() => setIsSelecting(false)}
        />
      )}
    </View>
  );
}

interface SelectBoxProps {
  label: string;
  valueLabel: string | undefined;
  onPress: () => void;
}

function SelectBox({ label, valueLabel, onPress }: SelectBoxProps) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${label} ${valueLabel ?? '선택'}`}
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

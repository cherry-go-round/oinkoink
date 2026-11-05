import { StyleSheet, View } from 'react-native';

import { fineSpacing } from '@/theme/spacing';

import { OptionRow } from './OptionRow';

interface ExclusiveChoiceListProps<T extends string> {
  options: { value: T; label: string }[];
  /** 다른 항목과 함께 고를 수 없는 마지막 항목 문구. 예: '해당 없음', '없음' */
  noneLabel: string;
  /** 고른 항목. null이면 아직 아무것도 안 골랐고, 빈 목록이면 '해당 없음'을 고른 것이다. */
  value: T[] | null;
  onChange: (value: T[] | null) => void;
}

/**
 * 복수 선택 + '해당 없음'(Figma `ON 7-1`·`ON 7-2`). '해당 없음'을 고르면 다른 항목이 풀리고,
 * 다른 항목을 고르면 '해당 없음'이 풀린다.
 */
export function ExclusiveChoiceList<T extends string>({
  options,
  noneLabel,
  value,
  onChange,
}: ExclusiveChoiceListProps<T>) {
  const selected = value ?? [];
  const isNoneSelected = value !== null && value.length === 0;

  function handleToggle(option: T) {
    const next = selected.includes(option)
      ? selected.filter((item) => item !== option)
      : options
          .map((item) => item.value)
          .filter((item) => item === option || selected.includes(item));
    onChange(next.length > 0 ? next : null);
  }

  return (
    <View style={styles.list}>
      {options.map((option) => (
        <OptionRow
          key={option.value}
          type="checkbox"
          label={option.label}
          isSelected={selected.includes(option.value)}
          onPress={() => handleToggle(option.value)}
        />
      ))}
      <OptionRow
        type="checkbox"
        label={noneLabel}
        isSelected={isNoneSelected}
        onPress={() => onChange(isNoneSelected ? null : [])}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  list: {
    gap: fineSpacing[10],
  },
});

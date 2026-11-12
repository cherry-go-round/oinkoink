import { StyleSheet, View } from 'react-native';

import { OptionRow } from '@/components/form/OptionRow';
import { fineSpacing } from '@/theme/spacing';

interface ExclusiveChoiceListProps<T extends string> {
  options: { value: T; label: string }[];
  /** 다른 항목과 함께 고를 수 없는 항목 문구. 예: '해당 없음', '없음' */
  noneLabel: string;
  /** '해당 없음' 줄의 위치. 복지(7-1)는 대부분 해당 없음이라 맨 위에 둔다(-477). 기본은 맨 아래 */
  nonePosition?: 'first' | 'last';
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
  nonePosition = 'last',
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

  const noneRow = (
    <OptionRow
      type="checkbox"
      label={noneLabel}
      isSelected={isNoneSelected}
      onPress={() => onChange(isNoneSelected ? null : [])}
    />
  );

  return (
    <View style={styles.list}>
      {nonePosition === 'first' && noneRow}
      {options.map((option) => (
        <OptionRow
          key={option.value}
          type="checkbox"
          label={option.label}
          isSelected={selected.includes(option.value)}
          onPress={() => handleToggle(option.value)}
        />
      ))}
      {nonePosition === 'last' && noneRow}
    </View>
  );
}

const styles = StyleSheet.create({
  list: {
    gap: fineSpacing[10],
  },
});

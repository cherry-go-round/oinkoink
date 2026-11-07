import { StyleSheet, Text, View } from 'react-native';

import { OptionRow } from '@/features/onboarding/components/OptionRow';
import { colors } from '@/theme/colors';
import { spacing } from '@/theme/spacing';
import { textStyles } from '@/theme/typography';

interface ChecklistInputProps {
  title: string;
  items: { id: string; label: string; isChecked: boolean }[];
  /** 모든 항목이 아니요면 「해당 없음」이 골라진다 */
  isNoneChecked: boolean;
  /** 항목을 고르거나 푼다. null이면 「해당 없음」 */
  onPress: (itemId: string | null) => void;
}

/** 대상 묶음의 체크 목록(보조금24 특성 선택과 같은 방식). 고르지 않은 항목은 아니요로 저장된다. */
export function ChecklistInput({ title, items, isNoneChecked, onPress }: ChecklistInputProps) {
  return (
    <View style={styles.container}>
      <Text style={styles.title}>{title}</Text>
      <Text style={styles.description}>해당하는 것을 모두 골라 주세요</Text>
      {items.map((item) => (
        <OptionRow
          key={item.id}
          label={item.label}
          type="checkbox"
          isSelected={item.isChecked}
          onPress={() => onPress(item.id)}
        />
      ))}
      <OptionRow
        label="해당 없음"
        type="checkbox"
        isSelected={isNoneChecked}
        onPress={() => onPress(null)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: spacing[8],
  },
  title: {
    ...textStyles.body14Bold,
    color: colors.textPrimary,
  },
  description: {
    ...textStyles.caption12Regular,
    marginTop: -spacing[4],
    color: colors.textSecondary,
  },
});

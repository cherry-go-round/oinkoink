import { Pressable, StyleSheet, Text } from 'react-native';

import { colors } from '@/theme/colors';
import { radius, sizes, spacing } from '@/theme/spacing';
import { textStyles } from '@/theme/typography';

import { Icon } from './Icon';

interface ChoiceRowProps {
  label: string;
  isSelected: boolean;
  onPress: () => void;
  /** list: 시트 목록용 연회색 칸, menu: 팝오버 안 투명 칸. 둘 다 44px */
  variant?: 'list' | 'menu';
}

/**
 * 시트·팝오버에서 하나를 고르는 줄(Figma 「Selectable Row」, 홈 기준 컴포넌트 `2021:1043`).
 * 고른 줄만 하늘 바탕 + 굵은 남색 글자 + ✓로 보인다. 고르지 않은 줄에는 표시를 두지 않는다.
 * 온보딩의 큰 선택지(Figma Choice Row `4:25`)는 `features/onboarding/components/OptionRow`다.
 */
export function ChoiceRow({ label, isSelected, onPress, variant = 'list' }: ChoiceRowProps) {
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityState={{ checked: isSelected }}
      onPress={onPress}
      style={[
        styles.container,
        variant === 'list' ? styles.list : styles.menu,
        isSelected && styles.selected,
      ]}
    >
      <Text style={isSelected ? styles.selectedLabel : styles.label}>{label}</Text>
      {isSelected && <Icon name="check" size={16} color={colors.textAccent} />}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing[8],
    height: sizes.choiceRowHeight,
  },
  list: {
    paddingHorizontal: spacing[16],
    borderRadius: radius[12],
    backgroundColor: colors.bgSubtle,
  },
  // 팝오버 안 줄. 바깥 16 − 여백 6 = 10
  menu: {
    paddingHorizontal: spacing[12],
    borderRadius: radius[10],
  },
  selected: {
    backgroundColor: colors.surfaceSelected,
  },
  label: {
    ...textStyles.body14Medium,
    flexShrink: 1,
    color: colors.textPrimary,
  },
  selectedLabel: {
    ...textStyles.body14Bold,
    flexShrink: 1,
    color: colors.textAccent,
  },
});

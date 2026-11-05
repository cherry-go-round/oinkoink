import { Image } from 'expo-image';
import { Pressable, StyleSheet, Text } from 'react-native';

import { colors } from '@/theme/colors';
import { radius, sizes, spacing } from '@/theme/spacing';
import { textStyles } from '@/theme/typography';

interface ChoiceRowProps {
  label: string;
  isSelected: boolean;
  onPress: () => void;
  /** list: 시트 목록용 회색 칸(46px), menu: 팝오버 안 투명 칸(42px) */
  variant?: 'list' | 'menu';
}

/** Figma Choice Row(`4:25`). 오른쪽 원이 선택 상태를 보여 준다. */
export function ChoiceRow({ label, isSelected, onPress, variant = 'list' }: ChoiceRowProps) {
  const isList = variant === 'list';

  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityState={{ checked: isSelected }}
      onPress={onPress}
      style={[
        styles.container,
        isList ? styles.list : styles.menu,
        isList && isSelected && styles.selectedList,
      ]}
    >
      <Text style={isList && isSelected ? styles.selectedLabel : styles.label}>{label}</Text>
      <Image
        source={
          isSelected
            ? require('@/assets/icons/choice-on.svg')
            : require('@/assets/icons/choice-off.svg')
        }
        style={styles.dot}
      />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing[8],
  },
  list: {
    height: sizes.choiceRowHeight,
    paddingHorizontal: spacing[16],
    borderRadius: radius[8],
    backgroundColor: colors.bgSubtle,
  },
  selectedList: {
    backgroundColor: colors.surfaceSelected,
  },
  menu: {
    height: sizes.choiceRowCompactHeight,
    paddingHorizontal: spacing[12],
    borderRadius: radius[6],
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
  dot: {
    width: sizes.choiceDot,
    height: sizes.choiceDot,
  },
});

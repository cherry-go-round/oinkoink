import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Icon } from '@/components/Icon';
import { Tossface, type TossfaceName } from '@/components/Tossface';
import { colors } from '@/theme/colors';
import { fineSpacing, radius, sizes, spacing } from '@/theme/spacing';
import { textStyles } from '@/theme/typography';

interface RecordChoiceRowProps {
  label: string;
  /** 이름 아래 한 줄(신청자 유형 풀이·진행 단계 풀이). 없으면 한 줄 칸이다 */
  description?: string;
  /** 진행 단계 줄 앞 토스페이스(28) */
  tossface?: TossfaceName;
  isSelected: boolean;
  onPress: () => void;
}

/**
 * 신청 기록 등록의 고르기 줄(-842, Figma 08 「공고 상세에서 진입 · 확정」). Choice Row 모양에 풀이 한 줄과 앞 아이콘을 더했다.
 * 고른 줄만 하늘 바탕 + 굵은 남색 글자 + ✓, 고르지 않은 줄은 연회색 바탕에 표시가 없다. 높이는 최소 56(줄 두 개면 58).
 * 글자는 Body/14(Foundations 단계, -697). 온보딩 큰 선택 줄(`OptionRow`, 16)보다 한 단계 작다.
 */
export function RecordChoiceRow({
  label,
  description,
  tossface,
  isSelected,
  onPress,
}: RecordChoiceRowProps) {
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityState={{ checked: isSelected }}
      accessibilityLabel={description ? `${label}, ${description}` : label}
      onPress={onPress}
      style={[
        styles.container,
        tossface && styles.withIcon,
        isSelected ? styles.selected : styles.unselected,
      ]}
    >
      {tossface ? <Tossface name={tossface} size={28} /> : null}
      <View style={styles.text}>
        <Text style={isSelected ? styles.selectedLabel : styles.label}>{label}</Text>
        {description ? <Text style={styles.description}>{description}</Text> : null}
      </View>
      {isSelected ? <Icon name="check" size={20} color={colors.textAccent} /> : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[12],
    minHeight: sizes.optionRowHeight,
    paddingVertical: spacing[8],
    paddingHorizontal: spacing[16],
    borderRadius: radius[12],
  },
  withIcon: {
    paddingLeft: spacing[12],
  },
  unselected: {
    backgroundColor: colors.bgSubtle,
  },
  selected: {
    backgroundColor: colors.surfaceSelected,
  },
  text: {
    flex: 1,
    gap: fineSpacing[2],
  },
  label: {
    ...textStyles.body14Medium,
    color: colors.textPrimary,
  },
  selectedLabel: {
    ...textStyles.body14Bold,
    color: colors.textAccent,
  },
  description: {
    ...textStyles.caption12Regular,
    color: colors.textSecondary,
  },
});

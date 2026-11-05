import { Image } from 'expo-image';
import { Pressable, StyleSheet, Text } from 'react-native';

import { colors } from '@/theme/colors';
import { radius, sizes, spacing } from '@/theme/spacing';
import { textStyles } from '@/theme/typography';
import { getRegionSummary } from '@/utils/region/region';
import type { InterestRegion } from '@/utils/region/types';

interface InterestRegionButtonProps {
  regions: InterestRegion[];
  onPress: () => void;
}

/** 관심 지역 버튼. 연회색(color/bg/subtle). 누르면 관심 지역 선택 시트가 열린다. */
export function InterestRegionButton({ regions, onPress }: InterestRegionButtonProps) {
  const summary = getRegionSummary(regions);

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`관심 지역 ${summary} 바꾸기`}
      onPress={onPress}
      style={styles.container}
    >
      <Text style={styles.label} numberOfLines={1}>
        {summary}
      </Text>
      <Image source={require('@/assets/icons/region-expand.svg')} style={styles.icon} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing[8],
    width: sizes.interestRegionWidth,
    height: sizes.chipHeight,
    paddingHorizontal: spacing[12],
    borderRadius: radius.full,
    backgroundColor: colors.bgSubtle,
  },
  label: {
    ...textStyles.caption12Medium,
    flexShrink: 1,
    color: colors.textPrimary,
  },
  icon: {
    width: sizes.iconMedium,
    height: sizes.iconMedium,
  },
});

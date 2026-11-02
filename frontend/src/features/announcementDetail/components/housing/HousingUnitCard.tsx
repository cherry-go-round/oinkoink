import { Image } from 'expo-image';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { colors } from '@/theme/colors';
import { fineSpacing, radius, sizes, spacing } from '@/theme/spacing';
import { textStyles } from '@/theme/typography';

import { formatWonRange } from '../../labels';
import type { HousingUnitSummary } from '../../types';

interface HousingUnitCardProps {
  unit: HousingUnitSummary;
  onPress: () => void;
}

/** 주택 탭 카드(Figma `385:220`): 대표 이미지 자리 · 이름 · 주소 · 보증금·월 임대료 범위 · 면적·호수. */
export function HousingUnitCard({ unit, onPress }: HousingUnitCardProps) {
  const metaItems = [
    unit.areaRange
      ? unit.areaRange.min === unit.areaRange.max
        ? `전용 ${unit.areaRange.min}㎡`
        : `전용 ${unit.areaRange.min}~${unit.areaRange.max}㎡`
      : null,
    unit.totalHouseholds !== null ? `총 ${unit.totalHouseholds.toLocaleString()}호` : null,
  ].filter((item): item is string => item !== null);
  const hasPrice = unit.depositRange !== null || unit.rentRange !== null;

  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => [styles.card, pressed && styles.cardPressed]}
    >
      <View style={styles.image}>
        <Image source={require('@/assets/icons/house.svg')} style={styles.imageIcon} />
      </View>
      <View style={styles.info}>
        <Text style={styles.name}>{unit.name}</Text>
        <Text style={styles.address}>{unit.address}</Text>
        <View style={styles.prices}>
          {hasPrice ? (
            <>
              {unit.depositRange ? (
                <Text style={styles.price}>{`보증금 ${formatWonRange(unit.depositRange)}`}</Text>
              ) : null}
              {unit.rentRange ? (
                <Text style={styles.price}>{`월 임대료 ${formatWonRange(unit.rentRange)}`}</Text>
              ) : null}
              {metaItems.length > 0 ? (
                <Text style={styles.meta}>{metaItems.join(' · ')}</Text>
              ) : null}
            </>
          ) : (
            <>
              <Text style={styles.meta}>주택형·신청 조건에 따라 달라요</Text>
              <Text style={styles.meta}>주택 상세에서 확인</Text>
            </>
          )}
        </View>
      </View>
      <Text style={styles.chevron}>›</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[16],
    padding: spacing[12],
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius[16],
    backgroundColor: colors.surface,
  },
  cardPressed: {
    backgroundColor: colors.bgSubtle,
  },
  image: {
    alignItems: 'center',
    justifyContent: 'center',
    width: sizes.housingImageWidth,
    height: sizes.housingImageHeight,
    borderRadius: radius[10],
    backgroundColor: colors.bgInfo,
  },
  imageIcon: {
    width: sizes.housingIcon,
    height: sizes.housingIcon,
  },
  info: {
    flex: 1,
  },
  name: {
    ...textStyles.body16Bold,
    color: colors.textPrimary,
  },
  address: {
    ...textStyles.caption12Regular,
    color: colors.textSecondary,
  },
  prices: {
    marginTop: fineSpacing[6],
  },
  price: {
    ...textStyles.caption12Bold,
    color: colors.textAccent,
  },
  meta: {
    ...textStyles.caption12Regular,
    color: colors.textSecondary,
  },
  chevron: {
    ...textStyles.body16Regular,
    color: colors.textSecondary,
  },
});

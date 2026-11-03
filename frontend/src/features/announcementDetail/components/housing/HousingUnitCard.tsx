import { Image } from 'expo-image';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { colors } from '@/theme/colors';
import { fineSpacing, radius, sizes, spacing } from '@/theme/spacing';
import { textStyles } from '@/theme/typography';

import { formatWon, formatWonRange, getRentStatusText } from '../../labels';
import type { RecruitUnit, SupplyFrame } from '../../types';

interface HousingUnitCardProps {
  unit: RecruitUnit;
  supplyFrame: SupplyFrame | null;
  onPress: () => void;
}

/**
 * 주택 탭 카드(Figma `385:220`, A15 모집단위 하나): 대표 이미지 자리 · 이름 · 지역 · 보증금·월 임대료 범위 · 면적·호수.
 * 호별형·물색형은 전용 디자인이 없어(A15 추가 확인) 같은 틀에서 그 공급 틀의 안내 줄만 바꾼다.
 */
export function HousingUnitCard({ unit, supplyFrame, onPress }: HousingUnitCardProps) {
  const metaItems = [
    unit.areaRange
      ? unit.areaRange.min === unit.areaRange.max
        ? `전용 ${unit.areaRange.min}㎡`
        : `전용 ${unit.areaRange.min}~${unit.areaRange.max}㎡`
      : null,
    unit.houseCount !== null ? `총 ${unit.houseCount.toLocaleString()}호` : null,
  ].filter((item): item is string => item !== null);
  const hasPrice = unit.depositRange !== null || unit.monthlyRentRange !== null;
  const noPriceLines = getNoPriceLines(unit, supplyFrame);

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
        {unit.regionLabel ? <Text style={styles.address}>{unit.regionLabel}</Text> : null}
        <View style={styles.prices}>
          {hasPrice ? (
            <>
              {unit.depositRange ? (
                <Text style={styles.price}>{`보증금 ${formatWonRange(unit.depositRange)}`}</Text>
              ) : null}
              {unit.monthlyRentRange ? (
                <Text style={styles.price}>
                  {`월 임대료 ${formatWonRange(unit.monthlyRentRange)}`}
                </Text>
              ) : null}
            </>
          ) : (
            noPriceLines.map((line) => (
              <Text key={line} style={styles.meta}>
                {line}
              </Text>
            ))
          )}
          {unit.rentConditional ? (
            <Text style={styles.meta}>주택형·조건에 따라 금액이 달라요</Text>
          ) : null}
          {metaItems.length > 0 ? <Text style={styles.meta}>{metaItems.join(' · ')}</Text> : null}
        </View>
      </View>
      <Text style={styles.chevron}>›</Text>
    </Pressable>
  );
}

/** 금액 범위가 없을 때 안내 줄. 물색형은 지원 한도, 호별형은 주택 목록 공개 여부, 그 밖은 값 상태 문구 */
function getNoPriceLines(unit: RecruitUnit, supplyFrame: SupplyFrame | null): string[] {
  if (supplyFrame === 'SEARCH') {
    return unit.supportLimitMax !== null
      ? [`지원 한도 최대 ${formatWon(unit.supportLimitMax)}`]
      : ['지원 한도는 주택 상세에서 확인'];
  }
  if (supplyFrame === 'UNIT' && unit.houseListPublic === false) {
    return ['주택 목록은 계약 시 안내돼요'];
  }
  const statusText = unit.rentStatus ? getRentStatusText(unit.rentStatus) : null;
  return [statusText ? `임대 조건 ${statusText}` : '임대 조건은 주택 상세에서 확인'];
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

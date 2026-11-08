import { StyleSheet, Text, View } from 'react-native';

import { colors } from '@/theme/colors';
import { fineSpacing, radius, spacing } from '@/theme/spacing';
import { textStyles } from '@/theme/typography';

import { getPlaceColor } from '../../complexMap';
import { formatDistance } from '../../labels';
import type { NearbyCategory } from '../../types';

interface NearbyPlaceListProps {
  category: NearbyCategory;
  radiusM: number;
}

/**
 * 고른 종류의 반경 안 시설(-520). 개수는 반경 안 전체, 목록은 가까운 순 최대 5곳이고 거리는 둥근 칩이다.
 * 이름은 카카오가 준 장소 이름 그대로다(공공기관이면 ○○동 행정복지센터처럼).
 */
export function NearbyPlaceList({ category, radiusM }: NearbyPlaceListProps) {
  const title = `반경 ${formatDistance(radiusM)} ${category.label} ${category.count}곳`;
  return (
    <View style={styles.container}>
      <Text style={styles.title}>{title}</Text>
      {category.places.length === 0 ? (
        <Text style={styles.empty}>{`반경 ${formatDistance(radiusM)} 안에 없어요.`}</Text>
      ) : (
        category.places.map((place, index) => (
          <View key={`${place.name}-${index}`} style={styles.row}>
            <View style={[styles.dot, { backgroundColor: getPlaceColor(category.code) }]} />
            <Text style={styles.name} numberOfLines={1}>
              {place.name}
            </Text>
            <View style={styles.chip}>
              <Text style={styles.chipText}>{formatDistance(place.distanceM)}</Text>
            </View>
          </View>
        ))
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: spacing[8],
  },
  title: {
    ...textStyles.caption12Medium,
    color: colors.textSecondary,
  },
  empty: {
    ...textStyles.body13Regular,
    color: colors.textMuted,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[8],
  },
  dot: {
    width: 8,
    height: 8,
    borderRadius: radius.full,
  },
  name: {
    ...textStyles.body13Regular,
    flex: 1,
    color: colors.textPrimary,
  },
  chip: {
    minWidth: 52,
    alignItems: 'center',
    paddingHorizontal: spacing[8],
    paddingVertical: fineSpacing[2],
    borderRadius: radius.full,
    backgroundColor: colors.bgInfo,
  },
  chipText: {
    ...textStyles.caption12Bold,
    color: colors.textAccent,
  },
});

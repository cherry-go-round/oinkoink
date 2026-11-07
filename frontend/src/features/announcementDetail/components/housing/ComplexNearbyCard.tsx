import { StyleSheet, Text, View } from 'react-native';

import { colors } from '@/theme/colors';
import { fineSpacing, radius, spacing } from '@/theme/spacing';
import { textStyles } from '@/theme/typography';

import { getPlaceColor } from '../../complexMap';
import { formatDistance } from '../../labels';
import type { NearbyCategory, NoticeComplex } from '../../types';

interface ComplexNearbyCardProps {
  complex: NoticeComplex;
  /** 주택 상세처럼 위에 이름이 이미 있으면 false로 이름·주소 줄을 뺀다 */
  showTitle?: boolean;
}

/**
 * 단지 하나의 주소·세대수와 반경 1km 생활시설(A28). 시설 줄의 색 점은 지도 점과 같은 색이고, 가장 가까운 곳의
 * 거리는 둥근 칩으로 보인다. 반경 안에 없으면 「없음」이다.
 */
export function ComplexNearbyCard({ complex, showTitle = true }: ComplexNearbyCardProps) {
  const meta = [
    complex.householdCount != null ? `${complex.householdCount.toLocaleString()}세대` : null,
    complex.moveInMonth ? `입주 ${complex.moveInMonth}` : null,
  ]
    .filter(Boolean)
    .join(' · ');
  return (
    <View style={styles.card}>
      {showTitle ? (
        <View style={styles.header}>
          <Text style={styles.name}>{complex.name ?? complex.address ?? '단지'}</Text>
          {complex.address ? <Text style={styles.meta}>{complex.address}</Text> : null}
        </View>
      ) : null}
      {meta ? <Text style={styles.meta}>{meta}</Text> : null}
      {complex.nearby ? (
        <View style={styles.nearby}>
          <Text style={styles.nearbyTitle}>{`반경 ${formatDistance(complex.nearby.radiusM)}`}</Text>
          {complex.nearby.categories.map((category) => (
            <NearbyRow key={category.code} category={category} />
          ))}
        </View>
      ) : complex.latitude == null ? (
        <Text style={styles.meta}>위치를 찾지 못했어요.</Text>
      ) : null}
    </View>
  );
}

function NearbyRow({ category }: { category: NearbyCategory }) {
  const nearest = category.places[0];
  return (
    <View style={styles.row}>
      <View style={[styles.dot, { backgroundColor: getPlaceColor(category.code) }]} />
      <Text style={styles.label}>{category.label}</Text>
      {category.count > 0 && nearest ? (
        <View style={styles.value}>
          <Text style={styles.count}>{`${category.count}곳`}</Text>
          <View style={styles.chip}>
            <Text style={styles.chipText}>{formatDistance(nearest.distanceM)}</Text>
          </View>
        </View>
      ) : (
        <Text style={styles.none}>없음</Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    gap: fineSpacing[6],
    padding: spacing[16],
    borderRadius: radius[12],
    backgroundColor: colors.bgSubtle,
  },
  header: {
    gap: fineSpacing[2],
  },
  name: {
    ...textStyles.body14Bold,
    color: colors.textPrimary,
  },
  meta: {
    ...textStyles.caption12Regular,
    color: colors.textSecondary,
  },
  nearby: {
    marginTop: fineSpacing[6],
    paddingTop: spacing[12],
    borderTopWidth: 1,
    borderTopColor: colors.divider,
    gap: spacing[8],
  },
  nearbyTitle: {
    ...textStyles.caption12Medium,
    color: colors.textSecondary,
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
  label: {
    ...textStyles.body13Regular,
    flex: 1,
    color: colors.textPrimary,
  },
  value: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: fineSpacing[6],
  },
  count: {
    ...textStyles.caption12Regular,
    color: colors.textSecondary,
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
  none: {
    ...textStyles.caption12Regular,
    color: colors.textMuted,
  },
});

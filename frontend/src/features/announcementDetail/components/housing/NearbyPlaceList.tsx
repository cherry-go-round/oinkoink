import { StyleSheet, Text, View } from 'react-native';

import { colors } from '@/theme/colors';
import { radius, spacing } from '@/theme/spacing';
import { textStyles } from '@/theme/typography';

import { getPlaceColor } from '../../complexMap';
import { formatDistance, getNearbyCountText } from '../../labels';
import type { NearbyCategory } from '../../types';

interface NearbyPlaceListProps {
  category: NearbyCategory;
  /** 단지 반경. 종류에 따로 반경이 있으면(버스 정류장 500m) 그 값을 쓴다 */
  radiusM: number;
}

/** 버스 정류장 종류 코드(-522). 목록 아래에 출처를 둔다 */
const BUS_CODE = 'BUS';

/**
 * 고른 종류의 반경 안 시설(-520, Figma 주택 상세 확정 `2167:5338` -746). 첫 줄은 「1km 안에 **지하철역 1곳**」
 * (종류·곳 수만 굵게), 없으면 「1km 안에 지하철역이 없어요」. 목록은 가까운 순 최대 5곳이고 거리는 글자만이다.
 * 이름은 카카오가 준 장소 이름 그대로다(공공기관이면 ○○동 행정복지센터처럼).
 * 버스 정류장은 국토교통부 TAGO·서울시 정보라 출처를 적는다(서울시는 공공누리 제1유형, -522).
 */
export function NearbyPlaceList({ category, radiusM: complexRadiusM }: NearbyPlaceListProps) {
  const radiusM = category.radiusM ?? complexRadiusM;
  const countText = getNearbyCountText(category.label, category.count, radiusM);
  return (
    <View style={styles.container}>
      <Text style={styles.title}>
        {countText.lead}
        {countText.strong ? <Text style={styles.titleStrong}>{` ${countText.strong}`}</Text> : null}
      </Text>
      {category.places.length === 0
        ? null
        : category.places.map((place, index) => (
            <View key={`${place.name}-${index}`} style={styles.row}>
              <View style={[styles.dot, { backgroundColor: getPlaceColor(category.code) }]} />
              <Text style={styles.name} numberOfLines={1}>
                {place.name}
              </Text>
              <Text style={styles.distance}>{formatDistance(place.distanceM)}</Text>
            </View>
          ))}
      {category.code === BUS_CODE ? (
        <Text style={styles.source}>정류장 정보: 국토교통부·서울특별시</Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: spacing[8],
  },
  title: {
    ...textStyles.body14Regular,
    color: colors.textSecondary,
  },
  titleStrong: {
    ...textStyles.body14Bold,
    color: colors.textPrimary,
  },
  source: {
    ...textStyles.caption12Regular,
    color: colors.textMuted,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[8],
  },
  dot: {
    width: spacing[8],
    height: spacing[8],
    borderRadius: radius.full,
  },
  name: {
    ...textStyles.body14Medium,
    flex: 1,
    color: colors.textPrimary,
  },
  distance: {
    ...textStyles.body14Medium,
    color: colors.textSecondary,
  },
});

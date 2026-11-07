import { useMemo } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { kakaoMapJsKey } from '@/api/config';
import { colors } from '@/theme/colors';
import { fineSpacing, radius, spacing } from '@/theme/spacing';
import { textStyles } from '@/theme/typography';

import { listLocatedComplexes } from '../../complexMap';
import { getNearbySummaryText } from '../../labels';
import type { NoticeComplex } from '../../types';
import { ComplexMap } from './ComplexMap';

interface ComplexLocationSectionProps {
  /** A28 단지 목록. 비어 있으면 이 칸을 그리지 않는다 */
  complexes: NoticeComplex[];
}

/**
 * 주택 탭 단지 위치·생활환경(A28, -505). 좌표가 있는 단지는 지도에 보이고, 단지마다 반경 1km 생활시설을 적는다.
 * 기관이 준 단지 목록이라 아래 모집단위 카드와 이름이 다를 수 있다.
 */
export function ComplexLocationSection({ complexes }: ComplexLocationSectionProps) {
  const located = useMemo(() => listLocatedComplexes(complexes), [complexes]);
  if (complexes.length === 0) {
    return null;
  }
  return (
    <View style={styles.container}>
      <Text style={styles.title}>{`단지 위치 ${complexes.length}곳`}</Text>
      {located.length > 0 ? <ComplexMap complexes={located} /> : null}
      {complexes.map((complex, index) => (
        <View key={`${complex.name ?? ''}-${index}`} style={styles.card}>
          <Text style={styles.name}>{complex.name ?? complex.address ?? '단지'}</Text>
          {complex.address ? <Text style={styles.meta}>{complex.address}</Text> : null}
          {complex.householdCount != null || complex.moveInMonth ? (
            <Text style={styles.meta}>
              {[
                complex.householdCount != null ? `${complex.householdCount}세대` : null,
                complex.moveInMonth ? `입주 ${complex.moveInMonth}` : null,
              ]
                .filter(Boolean)
                .join(' · ')}
            </Text>
          ) : null}
          {complex.nearby ? (
            <View style={styles.nearby}>
              {complex.nearby.categories.map((category) => (
                <View key={category.code} style={styles.nearbyRow}>
                  <Text style={styles.nearbyLabel}>{category.label}</Text>
                  <Text style={styles.nearbyValue}>{getNearbySummaryText(category)}</Text>
                </View>
              ))}
            </View>
          ) : complex.latitude == null ? (
            <Text style={styles.meta}>위치를 찾지 못했어요.</Text>
          ) : null}
        </View>
      ))}
      <Text style={styles.source}>
        {`반경 1km 안 시설 · 지도 ${kakaoMapJsKey ? '카카오' : '© OpenStreetMap'} · 시설 정보 카카오 · 단지 이름은 기관 기준이에요`}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: spacing[12],
  },
  title: {
    ...textStyles.body14Bold,
    color: colors.textPrimary,
  },
  card: {
    gap: fineSpacing[2],
    padding: spacing[12],
    borderRadius: radius[12],
    backgroundColor: colors.bgSubtle,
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
    marginTop: spacing[8],
    gap: fineSpacing[2],
  },
  nearbyRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  nearbyLabel: {
    ...textStyles.caption12Medium,
    color: colors.textPrimary,
  },
  nearbyValue: {
    ...textStyles.caption12Regular,
    color: colors.textSecondary,
  },
  source: {
    ...textStyles.caption12Regular,
    color: colors.textSecondary,
  },
});

import { useMemo } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { kakaoMapJsKey } from '@/api/config';
import { colors } from '@/theme/colors';
import { spacing } from '@/theme/spacing';
import { textStyles } from '@/theme/typography';

import { listLocatedComplexes } from '../../complexMap';
import type { NoticeComplex } from '../../types';
import { ComplexMap } from './ComplexMap';
import { ComplexNearbyCard } from './ComplexNearbyCard';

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
        <ComplexNearbyCard key={`${complex.name ?? ''}-${index}`} complex={complex} />
      ))}
      <Text style={styles.source}>{getComplexSourceText()}</Text>
    </View>
  );
}

/** 지도·시설 출처 안내 한 줄. 주택 상세에서도 쓴다. */
export function getComplexSourceText(): string {
  const map = kakaoMapJsKey ? '카카오' : '© OpenStreetMap';
  return `지도 ${map} · 시설 정보 카카오 · 단지 이름은 기관 기준이에요`;
}

const styles = StyleSheet.create({
  container: {
    gap: spacing[12],
  },
  title: {
    ...textStyles.body14Bold,
    color: colors.textPrimary,
  },
  source: {
    ...textStyles.caption12Regular,
    color: colors.textMuted,
  },
});

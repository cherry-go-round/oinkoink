import { useCallback, useMemo, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { colors } from '@/theme/colors';
import { fineSpacing, radius, spacing } from '@/theme/spacing';
import { textStyles } from '@/theme/typography';

import {
  getInitialSelection,
  keepCategoryCode,
  listLocatedComplexes,
  type ComplexMapSelection,
} from '../../complexMap';
import type { NoticeComplex } from '../../types';
import { ComplexMap } from './ComplexMap';
import { NearbyCategoryChips } from './NearbyCategoryChips';
import { NearbyPlaceList } from './NearbyPlaceList';

interface ComplexExplorerProps {
  /** A28 단지 목록(주택 상세는 맞춘 단지 하나) */
  complexes: NoticeComplex[];
}

/**
 * 단지 주변 생활시설 둘러보기(A28, -520). 종류 칩을 하나 고르면 지도와 아래 목록에 그 종류만 보인다.
 * 단지가 여럿이면 지도에서 단지 핀을 눌러 기준 단지를 바꾼다. 위에서부터 칩 → 지도 → 고른 단지 → 시설 목록.
 */
export function ComplexExplorer({ complexes }: ComplexExplorerProps) {
  const located = useMemo(() => listLocatedComplexes(complexes), [complexes]);
  const [selection, setSelection] = useState<ComplexMapSelection>(() =>
    getInitialSelection(complexes),
  );
  const complexIndex = selection.complexIndex < complexes.length ? selection.complexIndex : 0;
  const complex = complexes[complexIndex];
  const categories = complex?.nearby?.categories ?? [];
  const categoryCode = keepCategoryCode(complex, selection.categoryCode);
  const category = categories.find((c) => c.code === categoryCode);
  const mapSelection = useMemo(
    () => ({ complexIndex, categoryCode }),
    [complexIndex, categoryCode],
  );

  const handleSelectComplex = useCallback(
    (index: number) =>
      setSelection((current) => ({
        complexIndex: index,
        categoryCode: keepCategoryCode(complexes[index], current.categoryCode),
      })),
    [complexes],
  );

  if (!complex) {
    return null;
  }
  const meta = [
    complex.householdCount != null ? `${complex.householdCount.toLocaleString()}세대` : null,
    complex.moveInMonth ? `입주 ${complex.moveInMonth}` : null,
  ]
    .filter(Boolean)
    .join(' · ');

  return (
    <View style={styles.container}>
      {categories.length > 0 ? (
        <NearbyCategoryChips
          categories={categories}
          selectedCode={categoryCode}
          onSelect={(code) => setSelection({ complexIndex, categoryCode: code })}
        />
      ) : null}
      {located.length > 0 ? (
        <ComplexMap
          complexes={located}
          selection={mapSelection}
          onSelectComplex={handleSelectComplex}
        />
      ) : null}
      {located.length > 1 ? (
        <Text style={styles.hint}>지도에서 단지 핀을 누르면 그 단지 기준으로 바뀌어요.</Text>
      ) : null}
      <View style={styles.card}>
        <View style={styles.complexText}>
          <Text style={styles.name}>{complex.name ?? complex.address ?? '단지'}</Text>
          {complex.address ? <Text style={styles.meta}>{complex.address}</Text> : null}
          {meta ? <Text style={styles.meta}>{meta}</Text> : null}
        </View>
        {category && complex.nearby ? (
          <View style={styles.places}>
            <NearbyPlaceList category={category} radiusM={complex.nearby.radiusM} />
          </View>
        ) : (
          <Text style={styles.meta}>
            {complex.latitude == null ? '위치를 찾지 못했어요.' : '주변 시설 정보가 없어요.'}
          </Text>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: spacing[12],
  },
  hint: {
    ...textStyles.caption12Regular,
    marginTop: -fineSpacing[6],
    color: colors.textSecondary,
  },
  card: {
    gap: fineSpacing[6],
    padding: spacing[16],
    borderRadius: radius[12],
    backgroundColor: colors.bgSubtle,
  },
  complexText: {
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
  places: {
    marginTop: fineSpacing[6],
    paddingTop: spacing[12],
    borderTopWidth: 1,
    borderTopColor: colors.divider,
  },
});

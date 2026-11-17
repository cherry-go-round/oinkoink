import { useCallback, useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Icon } from '@/components/Icon';
import { CommutePanel } from '@/features/commute/components/CommutePanel';
import { colors } from '@/theme/colors';
import { fineSpacing, radius, spacing } from '@/theme/spacing';
import { textStyles } from '@/theme/typography';

import {
  getComplexDisplayName,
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
  /** 주소 복사 안내. 화면이 토스트로 띄운다 */
  onMessage?: (message: string) => void;
}

/**
 * 주소를 복사한다. `expo-clipboard`는 네이티브 모듈이라, 모듈이 없는 앱(새 빌드 전)에서는 불러오기부터 실패하므로
 * 누를 때 불러오고 실패를 감싼다.
 */
async function copyText(text: string): Promise<boolean> {
  try {
    const Clipboard = await import('expo-clipboard');
    return await Clipboard.setStringAsync(text);
  } catch {
    return false;
  }
}

/**
 * 단지 주변 생활시설 둘러보기(A28, -520, Figma 주택 상세 확정 `2167:5298` -746). 종류 칩을 하나 고르면 지도와 아래
 * 목록에 그 종류만 보인다. 단지가 여럿이면 지도에서 단지 핀을 눌러 기준 단지를 바꾼다.
 * 위에서부터 칩 → 지도 → 단지 카드(주소 복사·시설 목록) → 출퇴근 시간(좌표가 있을 때 늘 펼쳐 둔다, Figma 제안 E).
 */
export function ComplexExplorer({ complexes, onMessage }: ComplexExplorerProps) {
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
  const commuteOrigin =
    complex.latitude != null && complex.longitude != null
      ? { key: `complex-${complexIndex}`, latitude: complex.latitude, longitude: complex.longitude }
      : null;

  async function handleCopyPress(address: string) {
    const isCopied = await copyText(address);
    onMessage?.(isCopied ? '주소를 복사했어요' : '주소를 복사하지 못했어요');
  }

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
        <Text style={styles.name}>
          {complex.name ? getComplexDisplayName(complex.name) : (complex.address ?? '단지')}
        </Text>
        {complex.address ? (
          <View style={styles.addressRow}>
            <Text style={styles.address}>{complex.address}</Text>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="주소 복사"
              hitSlop={spacing[8]}
              onPress={() => handleCopyPress(complex.address ?? '')}
              style={styles.copyButton}
            >
              <Icon name="copy" size={16} color={colors.textAccent} />
              <Text style={styles.copyLabel}>복사</Text>
            </Pressable>
          </View>
        ) : null}
        {category && complex.nearby ? (
          <View style={styles.places}>
            <NearbyPlaceList category={category} radiusM={complex.nearby.radiusM} />
          </View>
        ) : (
          <Text style={styles.meta}>
            {commuteOrigin ? '주변 시설 정보가 없어요.' : '위치를 찾지 못했어요.'}
          </Text>
        )}
      </View>
      {commuteOrigin ? (
        <View style={styles.commute}>
          <View style={styles.commuteHeader}>
            <Text style={styles.commuteTitle}>출퇴근 시간</Text>
            <Text style={styles.meta}>대중교통 · 다음 평일 오전 8시 출발 기준</Text>
          </View>
          <CommutePanel origin={commuteOrigin} />
        </View>
      ) : null}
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
  // 연회색 상자, 그림자 없음(Figma `2167:5332`)
  card: {
    gap: spacing[8],
    padding: spacing[16],
    borderRadius: radius[20],
    backgroundColor: colors.bgSubtle,
  },
  name: {
    ...textStyles.body16Bold,
    color: colors.textPrimary,
  },
  addressRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing[12],
  },
  address: {
    ...textStyles.body14Regular,
    flex: 1,
    color: colors.textPrimary,
  },
  copyButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[4],
    padding: spacing[4],
    borderRadius: radius.full,
  },
  copyLabel: {
    ...textStyles.body14Bold,
    color: colors.textAccent,
  },
  meta: {
    ...textStyles.caption12Regular,
    color: colors.textSecondary,
  },
  // 구분선 위 여백(Figma Gap 6 + 사이 8 = 14)
  places: {
    marginTop: fineSpacing[6],
    paddingTop: spacing[12],
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  // 출퇴근 시간(Figma 제안 `2174:361`). 제목 위 여백 12 + 사이 12
  commute: {
    gap: spacing[12],
    paddingTop: spacing[12],
  },
  commuteHeader: {
    gap: fineSpacing[2],
  },
  commuteTitle: {
    ...textStyles.body16Bold,
    color: colors.textPrimary,
  },
});
